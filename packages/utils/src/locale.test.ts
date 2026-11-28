import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contentLocale, parseLocale, uiLocale } from "./locale";

void describe("locale codes", () => {
  void it("reads any French code, in any case, as fr-FR", () => {
    assert.equal(parseLocale("fr"), "fr-FR");
    assert.equal(parseLocale("fr-FR"), "fr-FR");
    assert.equal(parseLocale("FR-fr"), "fr-FR");
    assert.equal(parseLocale(" fr-CA,fr;q=0.9"), "fr-FR");
  });

  void it("defaults omitted and other codes to en-US", () => {
    assert.equal(parseLocale(undefined), "en-US");
    assert.equal(parseLocale(null), "en-US");
    assert.equal(parseLocale("en"), "en-US");
    assert.equal(parseLocale("de"), "en-US");
  });

  void it("narrows a code to the UI locales", () => {
    assert.equal(uiLocale("fr-FR"), "fr");
    assert.equal(uiLocale("pt-BR"), "pt");
    assert.equal(uiLocale("ES"), "es");
    assert.equal(uiLocale("de"), "de");
    assert.equal(uiLocale("it"), "en");
    assert.equal(uiLocale(undefined), "en");
  });

  void it("falls back to English for content without the UI locale", () => {
    assert.equal(contentLocale("fr"), "fr");
    assert.equal(contentLocale("pt"), "en");
    assert.equal(contentLocale("de"), "en");
  });
});
