import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const htmlFiles = readdirSync(root).filter(name => name.endsWith(".html"));
const serviceWorker = read("service-worker.js");
const appFilesMatch = serviceWorker.match(/const APP_FILES = (\[[\s\S]*?\]);/);
assert.ok(appFilesMatch, "service-worker.js must define APP_FILES");
const appFiles = new Set(JSON.parse(appFilesMatch[1]));

test("all local HTML JavaScript and CSS references exist and versioned URLs are cached", () => {
  const missing = [];
  for (const file of htmlFiles) {
    const html = read(file);
    const refs = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|mjs|css)(?:\?[^"']*)?)["']/gi)]
      .map(match => match[1])
      .filter(ref => !/^https?:\/\//i.test(ref));
    for (const ref of refs) {
      const relative = decodeURIComponent(ref.split("?")[0].replace(/^\.\//, ""));
      if (!existsSync(new URL(relative, root))) missing.push(file + " -> " + ref + " (missing file)");
      if (ref.includes("?v=") && !appFiles.has("./" + ref.replace(/^\.\//, ""))) {
        missing.push(file + " -> " + ref + " (not listed in APP_FILES)");
      }
    }
  }
  assert.deepEqual(missing, []);
});

test("profile page contains both email and phone change controls", () => {
  const html = read("profile.html");
  for (const id of [
    "startEmailChange", "emailChangeFields", "changeEmail", "saveEmailChange",
    "cancelEmailChange", "emailChangeMessage", "startPhoneChange",
    "phoneChangeFields", "changePhone", "saveContactPhone", "cancelPhoneChange"
  ]) assert.ok(html.includes('id="' + id + '"'), "Missing profile control: " + id);
});

test("materials route resolves to its own page and uses exported globals", () => {
  const html = read("materials.html");
  assert.match(serviceWorker, /\["materials",\s*"materials\.html"\]/);
  assert.match(html, /StudyHubDB\.init\(\)/);
  assert.match(html, /StudyHubEducation\.init\(\)/);
  assert.doesNotMatch(html, /إفهمDB|إفهمEducation/);
});

test("AI endpoints require the shared auth and rate-limit guard", () => {
  assert.match(read("api/nvidia-study.js"), /authorizeAndLimit/);
  assert.match(read("api/nvidia-exam.js"), /authorizeAndLimit/);
  assert.match(read("lib/request-guard.cjs"), /auth\/v1\/user/);
  assert.match(read("lib/request-guard.cjs"), /consume_ai_api_rate_limit/);
  assert.ok(!existsSync(new URL("api/summarize-pdf.js", root)), "Deprecated summarize endpoint should be deleted");
});
