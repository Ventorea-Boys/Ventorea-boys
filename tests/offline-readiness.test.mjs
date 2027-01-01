import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const rootFiles = readdirSync(root);
const htmlFiles = rootFiles.filter(name => name.endsWith(".html"));
const browserFiles = rootFiles.filter(name => /\.(html|js|mjs)$/.test(name));
const serviceWorker = read("service-worker.js");
const appFiles = JSON.parse(serviceWorker.match(/const APP_FILES = (\[[\s\S]*?\]);/)[1]);

function walk(dir) {
  return readdirSync(new URL(dir, root)).flatMap(name => {
    const path = dir + name;
    return statSync(new URL(path, root)).isDirectory() ? walk(path + "/") : [path];
  });
}

test("no browser file loads a runtime script or stylesheet from a third-party CDN", () => {
  const offenders = [];
  for (const file of browserFiles) {
    const text = read(file);
    for (const match of text.matchAll(/https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)[^\s"'`)]*/g)) {
      offenders.push(file + " -> " + match[0]);
    }
  }
  assert.deepEqual(offenders, []);
});

test("every vendored library used by the pages exists locally", () => {
  for (const file of [
    "vendor/supabase/supabase.umd.js", "vendor/tus/tus.min.js",
    "vendor/pdfjs/pdf.mjs", "vendor/pdfjs/pdf.worker.mjs",
    "vendor/katex/katex.mjs", "vendor/katex/katex.min.css"
  ]) assert.ok(existsSync(new URL(file, root)), "Missing vendored file: " + file);
});

test("every APP_FILES entry exists on disk (cache.addAll would otherwise fail install)", () => {
  const missing = appFiles
    .map(entry => decodeURIComponent(entry.split("?")[0].replace(/^\.\//, "")))
    .filter(path => path && !existsSync(new URL(path, root)));
  assert.deepEqual(missing, []);
});

test("every HTML page and every vendored file is precached for offline use", () => {
  const cached = new Set(appFiles.map(entry => entry.split("?")[0]));
  const notCached = [
    ...htmlFiles.map(file => "./" + file),
    ...walk("vendor/").filter(file => /\.(js|mjs|css|woff2)$/.test(file)).map(file => "./" + file)
  ].filter(file => !cached.has(file));
  assert.deepEqual(notCached, []);
});

test("every local script/stylesheet with a query string is precached with that exact URL", () => {
  const missing = [];
  for (const file of htmlFiles) {
    for (const match of read(file).matchAll(/(?:src|href)=["']([^"']+\.(?:js|mjs|css)\?[^"']*)["']/gi)) {
      const ref = match[1];
      if (/^https?:/i.test(ref)) continue;
      const normalized = "./" + ref.replace(/^\.\//, "");
      if (!appFiles.includes(normalized)) missing.push(file + " -> " + ref);
    }
  }
  assert.deepEqual(missing, []);
});

test("service worker uses a new cache version and does not bypass same-origin assets", () => {
  assert.match(serviceWorker, /const CACHE_VERSION="studyhub-wallet-v83-offline"/);
  assert.doesNotMatch(serviceWorker, /url\.origin !== self\.location\.origin\) return;\s*\n\s*\/\/ Never cache/);
});

test("auth falls back to the cached session when the network is unreachable", () => {
  const auth = read("auth.js");
  assert.match(auth, /resolveAuthUser/);
  assert.match(auth, /client\.auth\.getSession\(\)/);
});
