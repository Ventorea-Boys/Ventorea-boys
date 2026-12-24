import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Node exam helper matches the Edge Function source", () => {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n").trimEnd();
  const source = read("../supabase/functions/study-assistant/exam.mjs").replace(/^export /gm, "");
  const expected = "// Generated from supabase/functions/study-assistant/exam.mjs for the Node runtime.\n" +
    source + "\n\nmodule.exports = { BATCH_SIZE, EXCERPT_SIZE, normalized, selectExamExcerpt, previousForPrompt, parseExamBatch, publicQuestions, collectExamBatch };";
  assert.equal(read("../lib/exam.cjs"), expected);
});
