import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createNameLocalizer } from "./names.js";

const teNames = JSON.parse(
  readFileSync(new URL("./locales/teNames.json", import.meta.url), "utf8")
);
const teOverrides = JSON.parse(
  readFileSync(new URL("./locales/teOverrides.json", import.meta.url), "utf8")
);
const nameMaps = Object.fromEntries(
  Object.keys(teNames).map((category) => [
    category,
    { ...teNames[category], ...(teOverrides[category] || {}) },
  ])
);
const { localizeName, resolveLocalizedSearchTerms } =
  createNameLocalizer(nameMaps);

test("English displays canonical source names only", () => {
  assert.equal(localizeName("en", "Tomato", "crops", "టమాటా"), "Tomato");
  assert.deepEqual(resolveLocalizedSearchTerms("en", "Tomato"), ["Tomato"]);
});

test("Telugu localizes every crop catalog entry", () => {
  assert.ok(Object.keys(nameMaps.crops).length >= 208);
  assert.ok(
    Object.values(nameMaps.crops).every((name) => /[\u0c00-\u0c7f]/u.test(name))
  );
  assert.equal(localizeName("te", "Tomato", "crops"), "టమాటా");
});

test("Telugu crop searches resolve to unchanged API names", () => {
  assert.deepEqual(resolveLocalizedSearchTerms("te", "టమాటా"), ["Tomato"]);
  assert.deepEqual(resolveLocalizedSearchTerms("te", "టమా"), ["Tomato"]);
});

test("Unknown names fall back without altering source values", () => {
  assert.equal(localizeName("te", "Unlisted Crop", "crops"), "Unlisted Crop");
  assert.deepEqual(resolveLocalizedSearchTerms("te", "Unlisted Crop"), ["Unlisted Crop"]);
});
