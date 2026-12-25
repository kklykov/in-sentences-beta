// The confirmation page (confirm/): what it tells the user and when it offers to open the app.
// Run: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import * as page from "../confirm/confirm.js";

const { strings } = page;

test("signed up elsewhere: the app moves on by itself, signing in by hand is the fallback", () => {
  assert.equal(
    strings.es.elsewhere,
    "Vuelve a la app y déjala abierta: seguirá sola en unos segundos. Si no lo hace, toca «Usar otro correo» y entra con tu correo y tu contraseña.",
  );
  // The other languages say the same, with the button names of the app.
  assert.match(strings.en.elsewhere, /keep it open: .*by itself.*If it doesn’t, tap “Use a different email”/);
  assert.match(strings.ru.elsewhere, /не закрывай его: .*само.*Если этого не произойдёт, нажми «Указать другую почту»/);
});

test("every text of the page exists in every language", () => {
  const html = readFileSync(new URL("../confirm/index.html", import.meta.url), "utf8");
  const used = [...html.matchAll(/data-text="(\w+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 0);
  for (const lang of ["en", "es", "ru"]) {
    for (const key of used) assert.ok(strings[lang][key], `${lang}.${key}`);
  }
});

// The browsers a confirmation e-mail is opened in.
const browsers = {
  "Android phone": ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36", 5, true],
  "Android, desktop site": ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36", 5, true],
  iPhone: ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1", 5, true],
  "iPad (says it is a Mac)": ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15", 5, true],
  unknown: ["", 0, true],
  Mac: ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36", 0, false],
  Linux: ["Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0", 0, false],
  Windows: ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36", 0, false],
  "Windows, touch screen": ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36", 10, false],
};

for (const [name, [userAgent, maxTouchPoints, expected]] of Object.entries(browsers)) {
  test(`the app can be opened here: ${name} → ${expected}`, () => {
    assert.equal(page.canOpenApp({ userAgent, maxTouchPoints }), expected);
  });
}

test("the button is shown only with a link and where the app can be", () => {
  const el = (dataset) => ({ dataset, hidden: true, textContent: "", href: "#" });
  const app = el({ show: "app" });
  const open = el({ open: "", text: "open" });
  const doc = {
    documentElement: {},
    querySelectorAll: (s) => (s === "[data-show]" ? [app] : [open]),
    querySelector: () => open,
  };
  const state = page.pageState(
    `?code=c1&lang=es&app=${encodeURIComponent(page.appLinks[0])}`,
  );
  page.render(doc, state, { canOpenApp: false });
  assert.equal(app.hidden, true);
  page.render(doc, state, { canOpenApp: true });
  assert.equal(app.hidden, false);
  assert.equal(open.href, "dev.koks.enfrases://auth-callback?code=c1");
  page.render(doc, { ...state, appLink: null }, { canOpenApp: true });
  assert.equal(app.hidden, true);
});
