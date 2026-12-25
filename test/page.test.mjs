// The download page (index.html): its languages.
// Run: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const body = html.slice(html.indexOf("<body>"));
const languages = ["ru", "en", "es"];

/** The language the page opens in for this browser and this saved choice. */
function openedIn(browser, saved = null) {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const root = {};
  const buttons = languages.map((set) => ({
    dataset: { set },
    setAttribute(name, value) {
      this[name] = value;
    },
    addEventListener() {},
  }));
  runInNewContext(script, {
    document: {
      documentElement: root,
      querySelectorAll: (s) => (s === ".switch button" ? buttons : []),
    },
    localStorage: { getItem: () => saved, setItem() {} },
    navigator: { language: browser },
    window: {},
  });
  assert.equal(root.className, `lang-${root.lang}`);
  const pressed = buttons.filter((b) => b["aria-pressed"] === "true");
  assert.deepEqual(pressed.map((b) => b.dataset.set), [root.lang]);
  return root.lang;
}

test("the page opens in the language of the browser, else in English", () => {
  assert.equal(openedIn("es-ES"), "es");
  assert.equal(openedIn("es"), "es");
  assert.equal(openedIn("ru-RU"), "ru");
  assert.equal(openedIn("en-US"), "en");
  assert.equal(openedIn("fr-FR"), "en");
  assert.equal(openedIn(undefined), "en");
});

test("the language chosen before wins over the browser's", () => {
  assert.equal(openedIn("ru-RU", "es"), "es");
  assert.equal(openedIn("es-ES", "en"), "en");
});

test("a saved value that is not a language of the page is ignored", () => {
  assert.equal(openedIn("es-ES", "de"), "es");
  assert.equal(openedIn("fr-FR", "undefined"), "en");
});

test("every language has a button and its own style rule", () => {
  for (const lang of languages) {
    assert.match(body, new RegExp(`<button type="button" data-set="${lang}"`), lang);
    assert.ok(html.includes(`.lang-${lang} [lang]:not([lang="${lang}"])`), lang);
  }
});

test("every text is in the three languages", () => {
  // The sequence of tags is the same in every language, and so are the list items.
  const outline = (lang) =>
    [...body.matchAll(new RegExp(`<(\\w+)[^>]* lang="${lang}"[^>]*>([\\s\\S]*?)</\\1>`, "g"))]
      .map(([, tag, text]) => `${tag}:${text.split("<li>").length - 1}`);
  assert.ok(outline("ru").length > 10);
  for (const lang of languages) assert.deepEqual(outline(lang), outline("ru"), lang);
});

test("the file size on the download button is readable (contrast 4.5 or more)", () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const luminance = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const opacity = Number(html.match(/\.btn small \{[^}]*opacity: ([\d.]+)/)?.[1] ?? 1);
  const themes = [...html.matchAll(/--button: (#\w{6});.*--on-button: (#\w{6});/g)];
  assert.equal(themes.length, 2);
  for (const [, back, front] of themes) {
    const under = rgb(back);
    const text = rgb(front).map((v, i) => v * opacity + under[i] * (1 - opacity));
    const [light, dark] = [luminance(text), luminance(under)].sort((a, b) => b - a);
    const contrast = (light + 0.05) / (dark + 0.05);
    assert.ok(contrast >= 4.5, `${front} on ${back}: ${contrast.toFixed(2)}`);
  }
});
