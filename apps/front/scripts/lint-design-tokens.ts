#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const FRONT_ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_ROOT = path.join(FRONT_ROOT, "app");
const FILE_EXTENSIONS = new Set([".vue", ".ts"]);
const SKIPPED_DIRECTORIES = new Set(["node_modules", ".nuxt", "dist"]);

const HUES =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|ink";

const COLOR_UTILITIES =
  "bg|text|border(?:-[xytrblse])?|ring|outline|fill|stroke|from|via|to|divide|decoration|caret|accent|shadow|placeholder";

interface Rule {
  id: string;
  pattern: RegExp;
  hint: string;
  allowedVariant?: RegExp;
}

const RULES: readonly Rule[] = [
  {
    hint: "two weights only: font-normal or font-medium",
    id: "weight",
    pattern: /^font-(?:thin|extralight|light|semibold|bold|extrabold|black)$/u,
  },
  {
    allowedVariant: /^first-letter$/u,
    hint: "sentence case: hierarchy comes from text-highlighted / text-muted, not caps or tracking",
    id: "case",
    pattern: /^(?:uppercase|tracking-(?:wide|wider|widest))$/u,
  },
  {
    hint: "semantic colors (bg-default, text-muted, border-default…) or hue roles (bg-red-solid, text-red-text…)",
    id: "palette",
    pattern: new RegExp(
      `^(?:${COLOR_UTILITIES})-(?:(?:${HUES})-\\d{2,3}|white|black)(?:/\\d+)?$`,
      "u",
    ),
  },
  {
    hint: "rounded-control, rounded-surface, rounded-overlay or rounded-full",
    id: "radius",
    pattern:
      /^rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?(?:-(?:xs|sm|md|lg|xl|2xl|3xl|4xl))?$/u,
  },
  {
    hint: "no shadows: a bg-elevated fill marks hover, border-default marks a control",
    id: "shadow",
    pattern: /^(?:shadow|drop-shadow|inset-shadow)(?:-(?:2xs|xs|sm|md|lg|xl|2xl|inner))?$/u,
  },
  {
    hint: "transition only transform and opacity (transition-transform, transition-opacity)",
    id: "transition",
    pattern: /^transition-all$/u,
  },
  {
    hint: "grid-module tokens: h-row, h-row-compact, h-row-header, h-rail-caption",
    id: "row-height",
    pattern: /^(?:h-11\.25|h-11\.5|h-8\.25|h-67(?:\.\d+)?|mt-11|leading-5\.5)$/u,
  },
  {
    hint: "use a theme token; arbitrary values are limited to grid templates and aspect ratios",
    id: "arbitrary",
    pattern: /^(?!(?:grid-cols|grid-rows|aspect)-\[)-?[a-z][a-z0-9-]*-\[[^\]]+\]$/u,
  },
];

const ESCAPE_TEMPLATE = /<!--\s*design-token:\s*\S[^>]*-->/gu;
const ESCAPE_SCRIPT = /\/\/\s*design-token:\s*\S.*$/gmu;
const TOKEN = /(?<=^|[\s"'`{[,])!?[a-z0-9@[-][^\s"'`{},]*(?=$|[\s"'`}:,\]])(?![^\S\n]*[=(.;?])/gmu;

interface Violation {
  file: string;
  line: number;
  rule: Rule;
  token: string;
}

const collectFiles = async (directory: string) => {
  const entries = await readdir(directory, { withFileTypes: true });

  const nested: string[][] = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return SKIPPED_DIRECTORIES.has(entry.name) ? [] : await collectFiles(fullPath);
      }

      return FILE_EXTENSIONS.has(path.extname(entry.name)) ? [fullPath] : [];
    }),
  );

  return nested.flat();
};

const splitVariants = (token: string) => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < token.length; index += 1) {
    const character = token[index];

    if (character === "[" || character === "(") {
      depth += 1;
    } else if (character === "]" || character === ")") {
      depth -= 1;
    } else if (character === ":" && depth === 0) {
      parts.push(token.slice(start, index));
      start = index + 1;
    }
  }

  parts.push(token.slice(start));

  return { utility: (parts.pop() ?? "").replaceAll("!", ""), variants: parts };
};

const escapedRanges = (content: string) => [
  ...[...content.matchAll(ESCAPE_TEMPLATE)].map((match) => {
    const start = match.index + match[0].length;
    const tagStart = content.indexOf("<", start);
    const tagEnd = content.indexOf("\n", content.indexOf(">", tagStart));

    return { end: tagEnd === -1 ? content.length : tagEnd, start };
  }),
  ...[...content.matchAll(ESCAPE_SCRIPT)].map((match) => {
    const start = match.index + match[0].length + 1;
    const end = content.indexOf("\n", start);

    return { end: end === -1 ? content.length : end, start };
  }),
];

const lineAt = (content: string, offset: number) => content.slice(0, offset).split("\n").length;

const scanFile = (file: string, content: string) => {
  const escaped = escapedRanges(content);

  return [...content.matchAll(TOKEN)].flatMap((match) => {
    const { utility, variants } = splitVariants(match[0]);

    const rule = RULES.find(
      (candidate) =>
        candidate.pattern.test(utility) &&
        !variants.some((variant) => candidate.allowedVariant?.test(variant) ?? false),
    );

    if (
      rule === undefined ||
      escaped.some(({ start, end }) => match.index >= start && match.index < end)
    ) {
      return [];
    }

    return [
      {
        file: path.relative(FRONT_ROOT, file),
        line: lineAt(content, match.index),
        rule,
        token: match[0],
      } satisfies Violation,
    ];
  });
};

const main = async () => {
  const files = await collectFiles(SCAN_ROOT);

  const fileViolations = await Promise.all(
    files.map(async (file) => scanFile(file, await readFile(file, "utf-8"))),
  );

  const violations = fileViolations.flat();

  if (violations.length === 0) {
    console.log("lint-design-tokens: ok");

    return;
  }

  for (const violation of violations) {
    console.error(
      `${violation.file}:${violation.line}  [${violation.rule.id}]  ${violation.token} — ${violation.rule.hint}`,
    );
  }

  console.error(
    "\nSee apps/front/DESIGN.md. For a justified exception, put <!-- design-token: reason --> before the element or // design-token: reason above the line.",
  );
  process.exit(1);
};

try {
  await main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
