// tools/check-release.mjs: the mistakes it must catch before a push to main.
// The data of these tests is invented; the real files are checked by the script itself.
// Run: node --test
import assert from "node:assert/strict";
import { test } from "node:test";

import { apkProblems, pageProblems, versionProblems } from "../tools/check-release.mjs";

const certificate = "c".repeat(64);
const apks = () => [
  {
    file: "en-frases-1.2.3-arm64.apk", bytes: 25_370_896, sha256: "a".repeat(64), certificates: [certificate],
    packageName: "dev.koks.enfrases", versionCode: 2042, versionName: "1.2.3", abis: ["arm64-v8a"], debuggable: false,
  },
  {
    file: "en-frases-1.2.3-armv7.apk", bytes: 23_160_622, sha256: "b".repeat(64), certificates: [certificate],
    packageName: "dev.koks.enfrases", versionCode: 1042, versionName: "1.2.3", abis: ["armeabi-v7a"], debuggable: false,
  },
];
const release = { version: "1.2.3", build: 42 };

const lines = () => ({ ru: ["Новое"], en: ["New"], es: ["Nuevo"] });
const versionFile = () => ({
  schema: 1,
  android: {
    latest_build: 42, latest_version: "1.2.3", min_build: 40,
    update_url: "https://kklykov.github.io/in-sentences-beta/", whats_new: lines(),
  },
  ios: { latest_build: 9, latest_version: "1.2.3", min_build: 7, update_url: "itms-beta://", whats_new: lines() },
});

const page = `
  <span class="badge" lang="ru">Тестовая версия 1.2.3 · Android</span>
  <span class="badge" lang="en">Test build 1.2.3 · Android</span>
  <span class="badge" lang="es">Versión de prueba 1.2.3 · Android</span>
  <a class="btn" href="downloads/en-frases-1.2.3-arm64.apk" download>
    <span lang="ru">Скачать APK <small>· 25 МБ</small></span>
    <span lang="en">Download the APK <small>· 25 MB</small></span>
    <span lang="es">Descargar el APK <small>· 25 MB</small></span>
  </a>
  <p class="alt" lang="ru"><a href="downloads/en-frases-1.2.3-armv7.apk" download>32</a></p>
  <p class="alt" lang="en"><a href="downloads/en-frases-1.2.3-armv7.apk" download>32</a></p>
  <p class="alt" lang="es"><a href="downloads/en-frases-1.2.3-armv7.apk" download>32</a></p>
  <p>arm64: <code>${"a".repeat(64)}</code></p>
  <p>armv7: <code>${"b".repeat(64)}</code></p>
  <p><span lang="ru">Подпись</span>: <code>${certificate}</code></p>
<footer>
  <span lang="ru">Обновлено 3 мая 2027 · версия 1.2.3 (42)</span>
  <span lang="en">Updated May 3, 2027 · version 1.2.3 (42)</span>
  <span lang="es">Actualizado el 3 de mayo de 2027 · versión 1.2.3 (42)</span>
</footer>`;

const one = (problems, expected) => {
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.match(problems[0], expected);
};

test("a consistent release has no problems", () => {
  assert.deepEqual(apkProblems(apks()), []);
  assert.deepEqual(versionProblems(versionFile(), release), []);
  assert.deepEqual(pageProblems(page, apks(), release), []);
});

test("version.json: numbers that would lock users out or hide the notice", () => {
  const change = (platform, field, value) => {
    const file = versionFile();
    file[platform][field] = value;
    return versionProblems(file, release);
  };
  one(change("android", "min_build", 43), /android: min_build 43 is above latest_build 42/);
  one(change("ios", "min_build", 10), /ios: min_build 10 is above latest_build 9/);
  one(change("android", "latest_build", 43), /android: latest_build 43 .* build 42/);
  one(change("android", "latest_build", 2042), /android: latest_build 2042/);
  one(change("android", "latest_version", "1.2.4"), /android: latest_version/);
  one(change("ios", "latest_build", "9"), /ios: latest_build/);
  one(change("ios", "min_build", 0), /ios: min_build/);
  one(change("ios", "update_url", "javascript:alert(1)"), /ios: update_url/);
});

test("version.json may still announce the previous build: it is updated last", () => {
  const file = versionFile();
  file.android.latest_build = 41;
  file.android.latest_version = "1.2.2";
  assert.deepEqual(versionProblems(file, release), []);
});

test("version.json: every language, one to three lines", () => {
  for (const value of [undefined, [], ["a", "b", "c", "d"], [" "], "text"]) {
    const file = versionFile();
    file.ios.whats_new.es = value;
    one(versionProblems(file, release), /ios: whats_new\.es/);
  }
});

test("version.json: schema and blocks", () => {
  one(versionProblems({ ...versionFile(), schema: 2 }, release), /schema/);
  one(versionProblems({ ...versionFile(), ios: undefined }, release), /ios: .*missing/);
});

test("APKs: package, version, build, processor, signature, debug", () => {
  const change = (field, value) => {
    const list = apks();
    list[1][field] = value;
    return apkProblems(list);
  };
  one(change("packageName", "dev.koks.enfrases.dev"), /package/);
  one(change("versionName", "1.2.2"), /version/);
  one(change("versionCode", 1041), /versionCode/);
  one(change("versionCode", 2042), /versionCode/);
  one(change("abis", ["arm64-v8a"]), /processor/);
  one(change("certificates", ["d".repeat(64)]), /signed/);
  one(change("debuggable", true), /debug/);
  one(apkProblems(apks().slice(0, 1)), /one arm64 and one armv7/);
  one(apkProblems([...apks(), { ...apks()[0], file: "en-frases-1.2.2-arm64.apk" }]), /one arm64 and one armv7/);
});

test("page: version, links, sizes, hashes, signature and date of every language", () => {
  const change = (from, to) => {
    assert.ok(page.includes(from), from);
    return pageProblems(page.replace(from, to), apks(), release);
  };
  one(change("prueba 1.2.3", "prueba 1.2.2"), /es: badge/);
  one(change("version 1.2.3 (42)", "version 1.2.3 (41)"), /en: footer/);
  one(change("3 мая 2027", "2 мая 2027"), /ru: footer/);
  one(change("3-armv7.apk", "2-armv7.apk"), /1\.2\.2-armv7\.apk/);
  one(change("· 25 МБ", "· 24 МБ"), /ru: size/);
  one(change("a".repeat(64), "f".repeat(64)), /arm64: SHA-256/);
  one(change(certificate, "f".repeat(64)), /signature/);
  one(change('<span class="badge" lang="es">Versión de prueba 1.2.3 · Android</span>', ""), /es: badge/);
});
