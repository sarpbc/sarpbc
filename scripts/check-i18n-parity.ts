import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const repository = path.resolve(import.meta.dirname, "..");

const REFERENCE_LOCALE = "en-US";

const localeValue = z.json();
const localeObject = z.record(z.string(), localeValue);

export type LocaleValue = z.infer<typeof localeValue>;

const leafMessages = (value: LocaleValue, prefix = "") => {
  const object = localeObject.safeParse(value);

  if (!object.success) {
    const leaf: [string, string][] = [[prefix, JSON.stringify(value)]];

    return leaf;
  }

  const leaves: [string, string][] = Object.entries(object.data).flatMap(([key, child]) =>
    leafMessages(child, prefix ? `${prefix}.${key}` : key),
  );

  return leaves;
};

const placeholders = (message: string) =>
  [
    ...new Set(
      Array.from(message.matchAll(/\{(?<name>\w+)\}/gu), (match) => match.groups?.name ?? ""),
    ),
  ]
    .toSorted()
    .join(",");

const subdirectories = (directory: string) =>
  existsSync(directory)
    ? readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? [path.join(directory, entry.name)] : [],
      )
    : [];

export const parityViolations = (directory: string) => {
  const messages = (locale: string) =>
    new Map(
      leafMessages(
        localeValue.parse(
          JSON.parse(readFileSync(path.join(directory, `${locale}.json`), "utf-8")),
        ),
      ),
    );

  const reference = messages(REFERENCE_LOCALE);

  const locales = readdirSync(directory)
    .flatMap((file) => (file.endsWith(".json") ? [path.basename(file, ".json")] : []))
    .filter((locale) => locale !== REFERENCE_LOCALE)
    .toSorted();

  return locales.flatMap((locale) => {
    const translation = messages(locale);

    return [
      ...[...reference.keys()].flatMap((key) =>
        translation.has(key) ? [] : [`${key}: missing in ${locale}`],
      ),
      ...[...translation.keys()].flatMap((key) =>
        reference.has(key) ? [] : [`${key}: missing in ${REFERENCE_LOCALE}`],
      ),
      ...[...reference].flatMap(([key, message]) => {
        const translated = translation.get(key);

        return translated === undefined || placeholders(message) === placeholders(translated)
          ? []
          : [`${key}: placeholders differ in ${locale}`];
      }),
    ];
  });
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const candidates = [
    ...readdirSync(path.join(repository, "apps")).flatMap((app) =>
      subdirectories(path.join(repository, "apps", app, "i18n")),
    ),
    ...readdirSync(path.join(repository, "packages")).map((name) =>
      path.join(repository, "packages", name, "src", "runtime", "locales"),
    ),
  ];

  const directories = candidates.filter((directory) =>
    existsSync(path.join(directory, `${REFERENCE_LOCALE}.json`)),
  );

  let failed = false;

  for (const directory of directories) {
    const violations = parityViolations(directory);

    if (violations.length > 0) {
      failed = true;
      const lines = violations.map((violation) => `  ${violation}`).join("\n");
      process.stderr.write(`${path.relative(repository, directory)}\n${lines}\n`);
    }
  }

  if (failed) {
    process.exitCode = 1;
  } else {
    process.stdout.write(`i18n parity checked in ${directories.length} locale folders.\n`);
  }
}
