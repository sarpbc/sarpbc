import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parityViolations } from "./check-i18n-parity.ts";
import type { LocaleValue } from "./check-i18n-parity.ts";

const locales = (english: LocaleValue, french: LocaleValue) => {
  const directory = mkdtempSync(path.join(tmpdir(), "i18n-parity-"));
  writeFileSync(path.join(directory, "en-US.json"), JSON.stringify(english));
  writeFileSync(path.join(directory, "fr-FR.json"), JSON.stringify(french));

  return directory;
};

void test("accepts locales with the same nested keys", () => {
  const directory = locales({ a: { b: "x" }, c: "y" }, { a: { b: "z" }, c: "w" });

  try {
    assert.deepEqual(parityViolations(directory), []);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
});

void test("reports a key missing from either locale", () => {
  const directory = locales({ a: { b: "x" }, only: "y" }, { a: {}, extra: "w" });

  try {
    assert.deepEqual(parityViolations(directory), [
      "a.b: missing in fr-FR",
      "only: missing in fr-FR",
      "extra: missing in en-US",
    ]);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
});

void test("checks every locale against en-US, including placeholders", () => {
  const directory = locales({ a: "{count} games", b: "x" }, { a: "{count} matchs", b: "y" });
  writeFileSync(path.join(directory, "pt-BR.json"), JSON.stringify({ a: "{total} jogos" }));

  try {
    assert.deepEqual(parityViolations(directory), [
      "b: missing in pt-BR",
      "a: placeholders differ in pt-BR",
    ]);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
});
