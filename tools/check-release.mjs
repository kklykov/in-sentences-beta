// Checks a release before it is pushed: what reaches `main` is published at once, and a wrong
// number in version.json reaches every installed app.
//
//   node tools/check-release.mjs
//
// Compares the APKs in downloads/ with what version.json, index.html and README.md say about
// them. Needs Node 20+, Java and the Android SDK build tools (ANDROID_HOME); no packages. Reads
// files only; nothing is changed or sent. Exit code 1 when something is wrong.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const languages = ["ru", "en", "es"];
const packageName = "dev.koks.enfrases";

/** SHA-256 of the certificate of every build; another one cannot be installed over the app. */
const releaseCertificate = "7ab5303fceea90aacb1aca95f8e9955fee16f3e949bfa0f852128109c880af15";

/**
 * `flutter build apk --split-per-abi` writes versionCode as this × 1000 + build. The app takes the
 * build back as versionCode % 1000, so builds stay below 1000.
 */
const processors = {
  arm64: { abi: "arm64-v8a", code: 2 },
  armv7: { abi: "armeabi-v7a", code: 1 },
};

const isBuild = (n) => Number.isInteger(n) && n >= 1 && n < 1000;

/** `arm64` of `en-frases-0.3.5-arm64.apk`, with its version. */
const parseName = (file) => {
  const m = file.match(/^en-frases-(\d+\.\d+\.\d+)-(arm64|armv7)\.apk$/);
  return m && { version: m[1], processor: m[2] };
};

/** The version and build of the APKs: what the page and version.json must say. */
export function releaseOf(apks) {
  return { version: apks[0]?.versionName, build: apks[0]?.versionCode % 1000 };
}

export function apkProblems(apks) {
  const names = apks.map((a) => parseName(a.file)?.processor);
  if (names.toSorted().join() !== "arm64,armv7") {
    return [`downloads/ must hold one arm64 and one armv7 APK, it has: ${apks.map((a) => a.file).join(", ") || "none"}`];
  }
  const problems = [];
  const { build } = releaseOf(apks);
  const certificate = apks[0].certificates.join();
  for (const apk of apks) {
    const { version, processor } = parseName(apk.file);
    const { abi, code } = processors[processor];
    const wrong = (text) => problems.push(`${apk.file}: ${text}`);
    if (apk.packageName !== packageName) wrong(`the package is ${apk.packageName}, not ${packageName}`);
    if (apk.versionName !== version) wrong(`the version inside is ${apk.versionName}`);
    if (!isBuild(build) || apk.versionCode !== code * 1000 + build) {
      wrong(`versionCode ${apk.versionCode} is not ${code} × 1000 + build ${build}`);
    }
    if (apk.abis.join() !== abi) wrong(`the processor is ${apk.abis.join() || "unknown"}, not ${abi}`);
    if (apk.certificates.length !== 1 || apk.certificates.join() !== certificate) {
      wrong(`signed with ${apk.certificates.join() || "nothing"}, ${apks[0].file} with ${certificate}`);
    }
    if (apk.debuggable) wrong("it is a debug build");
  }
  return problems;
}

/**
 * The rules the app reads version.json with (PLAN.md 24.1 of the app: a file that breaks one is
 * ignored, and nobody hears of the new version), and its Android build against the APKs. An older
 * build is fine: the file is updated last, once the APKs are on the page.
 */
export function versionProblems(file, release) {
  const problems = [];
  if (file?.schema !== 1) problems.push(`version.json: schema must be 1, not ${file?.schema}`);
  for (const platform of ["android", "ios"]) {
    const wrong = (text) => problems.push(`version.json, ${platform}: ${text}`);
    const block = file?.[platform];
    if (typeof block !== "object" || block === null) {
      wrong("the block is missing");
      continue;
    }
    const { latest_build: latest, latest_version: version, min_build: min, update_url: url } = block;
    if (!isBuild(latest)) wrong(`latest_build ${latest} is not a build number (1 to 999)`);
    if (!isBuild(min)) wrong(`min_build ${min} is not a build number (1 to 999)`);
    if (isBuild(latest) && isBuild(min) && min > latest) {
      wrong(`min_build ${min} is above latest_build ${latest}`);
    }
    if (typeof version !== "string" || !version.trim()) wrong("latest_version is empty");
    if (!/^(https:\/\/[^/]|itms-beta:)/.test(url)) wrong(`update_url ${url} is not https: or itms-beta:`);
    for (const lang of languages) {
      const lines = block.whats_new?.[lang];
      const good = Array.isArray(lines) && lines.length >= 1 && lines.length <= 3 &&
        lines.every((l) => typeof l === "string" && l.trim());
      if (!good) wrong(`whats_new.${lang} must have one to three lines`);
    }
    if (platform === "android" && isBuild(latest)) {
      if (latest > release.build) wrong(`latest_build ${latest} is not published, the APKs are build ${release.build}`);
      if (latest === release.build && version !== release.version) {
        wrong(`latest_version is ${version}, the APKs are ${release.version}`);
      }
    }
  }
  return problems;
}

export function pageProblems(html, apks, release) {
  const problems = [];
  const wrong = (text) => problems.push(`index.html, ${text}`);
  const textOf = (lang, from, to) => {
    const part = html.slice(html.indexOf(from), to ? html.indexOf(to) : undefined);
    return part.match(new RegExp(`lang="${lang}"[^>]*>([^<]*)`))?.[1];
  };
  const find = (processor) => apks.find((a) => parseName(a.file)?.processor === processor);

  const date = new Date(`${textOf("en", "<footer>")?.match(/\w+ \d+, \d{4}/)?.[0]} UTC`);
  if (isNaN(date)) wrong("en: footer has no date");
  const megabytes = Math.round(find("arm64").bytes / 1e6);
  for (const lang of languages) {
    const badge = html.match(new RegExp(`class="badge" lang="${lang}">([^<]*)`))?.[1] ?? "";
    if (!badge.includes(` ${release.version} `)) wrong(`${lang}: badge "${badge}" is not of ${release.version}`);

    const footer = textOf(lang, "<footer>") ?? "";
    // Russian adds "г." after the year.
    const day = isNaN(date) ? "" : new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" })
      .format(date).replace(/\s*г\.$/, "");
    if (!footer.includes(` ${release.version} (${release.build})`) || !footer.includes(` ${day} `)) {
      wrong(`${lang}: footer "${footer}" is not of ${release.version} (${release.build}), ${day}`);
    }

    const size = html.match(new RegExp(`lang="${lang}">[^<]*<small>· (\\d+) `))?.[1];
    if (Number(size) !== megabytes) wrong(`${lang}: size ${size} is not ${megabytes} MB`);
  }

  const links = [...html.matchAll(/href="downloads\/([^"]+)"/g)].map((m) => m[1]);
  for (const link of new Set(links)) {
    if (!apks.some((a) => a.file === link)) wrong(`the link to ${link} has no file`);
  }
  for (const [processor, count] of [["arm64", 1], ["armv7", languages.length]]) {
    const found = links.filter((l) => parseName(l)?.processor === processor).length;
    if (found !== count) wrong(`${found} links to the ${processor} APK, not ${count}`);
    const { sha256 } = find(processor);
    if (!html.includes(`${processor}: <code>${sha256}</code>`)) wrong(`${processor}: SHA-256 is not ${sha256}`);
  }
  const certificate = apks[0].certificates[0];
  if (!html.includes(`: <code>${certificate}</code>`)) wrong(`signature is not ${certificate}`);
  return problems;
}

/** The newest build tools of the Android SDK. */
function buildTools() {
  const sdk = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    join(homedir(), "AppData/Local/Android/Sdk"),
    join(homedir(), "Library/Android/sdk"),
    join(homedir(), "Android/Sdk"),
  ].find((dir) => dir && existsSync(join(dir, "build-tools")));
  if (!sdk) throw new Error("no Android SDK build tools found; set ANDROID_HOME");
  const [newest] = readdirSync(join(sdk, "build-tools"))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return join(sdk, "build-tools", newest);
}

function readApk(folder, file, tools) {
  const path = join(folder, file);
  const run = (command, ...args) => execFileSync(command, args, { encoding: "utf8" });
  const badging = run(join(tools, "aapt2"), "dump", "badging", path);
  // Fails when the signature is not valid.
  const signature = run("java", "-jar", join(tools, "lib", "apksigner.jar"), "verify", "--print-certs", path);
  const [, name, code, version] =
    badging.match(/^package: name='([^']*)' versionCode='(\d+)' versionName='([^']*)'/m);
  const bytes = readFileSync(path);
  return {
    file,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    certificates: [...signature.matchAll(/^Signer .*certificate SHA-256 digest: (\w+)/gm)].map((m) => m[1]),
    packageName: name,
    versionCode: Number(code),
    versionName: version,
    abis: [...(badging.match(/^native-code: (.*)$/m)?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]),
    debuggable: /^application-debuggable/m.test(badging),
  };
}

function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const read = (file) => readFileSync(join(root, file), "utf8");
  const downloads = join(root, "downloads");
  const tools = buildTools();
  const apks = readdirSync(downloads).sort().map((file) => readApk(downloads, file, tools));
  const file = JSON.parse(read("version.json"));

  let problems = apkProblems(apks);
  if (problems.length === 0) {
    const release = releaseOf(apks);
    if (apks[0].certificates[0] !== releaseCertificate) {
      problems.push(`the APKs are signed with ${apks[0].certificates[0]}, not with the release key`);
    }
    if (!read("README.md").includes(releaseCertificate)) problems.push("README.md: the signature is another one");
    problems = [...problems, ...versionProblems(file, release), ...pageProblems(read("index.html"), apks, release)];
    console.log(`APKs: ${release.version} (${release.build})`);
  }
  if (problems.length > 0) {
    console.error(`\nDo not publish:\n${problems.map((p) => `- ${p}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  // What no file here can tell: read these lines before pushing.
  const { android, ios } = file;
  console.log(`Android: announces ${android.latest_version} (${android.latest_build}); builds below ${android.min_build} stop working`);
  console.log(`iOS: announces ${ios.latest_version} (${ios.latest_build}); builds below ${ios.min_build} stop working`);
  console.log(`Check by hand: build ${ios.latest_build} is available in TestFlight, and both limits are meant.`);
  console.log("\nEverything matches.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
