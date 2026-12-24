import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import * as exam from "../supabase/functions/study-assistant/exam.mjs";

function fixture() {
  const tables = {
    study_documents: [{ id: "doc", user_id: "user", title: "Biology.pdf" }],
    exam_attempts: [], exam_answer_keys: [], quiz_results: [],
    student_rankings: [{ user_id: "user", level_points: 0 }]
  };
  let nextId = 0, handler, calls = 0;
  class Query {
    constructor(name) { this.name = name; this.filters = []; this.action = "select"; }
    select() { return this; }
    eq(key, value) { this.filters.push(row => row[key] === value); return this; }
    insert(value) { this.action = "insert"; this.value = value; return this; }
    update(value) { this.action = "update"; this.value = value; return this; }
    delete() { this.action = "delete"; return this; }
    execute() {
      const rows = tables[this.name], matches = rows.filter(row => this.filters.every(f => f(row)));
      if (this.action === "insert") {
        const row = { ...this.value };
        if (this.name === "exam_attempts") row.id = "attempt-" + ++nextId;
        rows.push(row); return { data: row, error: null };
      }
      if (this.action === "update") matches.forEach(row => Object.assign(row, this.value));
      if (this.action === "delete") tables[this.name] = rows.filter(row => !matches.includes(row));
      return { data: matches, error: null };
    }
    async single() { const result = this.execute(); return { ...result, data: Array.isArray(result.data) ? result.data[0] || null : result.data }; }
    async maybeSingle() { return this.single(); }
    then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject); }
  }
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "user" } }, error: null }) },
    from: name => new Query(name)
  };
  const deno = { env: { get: () => "test" }, serve: fn => { handler = fn; } };
  const fakeFetch = async (_url, init) => {
    calls++;
    const { count, previousQuestions } = JSON.parse(init.body);
    const questions = Array.from({ length: count }, (_, i) => ({
      question: "Question " + (previousQuestions.length + i),
      options: ["A", "B", "C", "D"], correct_index: 0, explanation: "Explanation"
    }));
    return Response.json({ questions });
  };
  const source = readFileSync(new URL("../supabase/functions/study-assistant/index.ts", import.meta.url), "utf8")
    .replace(/^import .*;\s*$/gm, "");
  const js = stripTypeScriptTypes(source);
  new Function("Deno", "createClient", "extractText", "getDocumentProxy", "BATCH_SIZE", "selectExamExcerpt",
    "parseExamBatch", "publicQuestions", "fetch", js)(
    deno, () => db, null, null, exam.BATCH_SIZE, exam.selectExamExcerpt, exam.parseExamBatch, exam.publicQuestions, fakeFetch
  );
  const request = async body => {
    const response = await handler(new Request("https://example.test", {
      method: "POST", headers: { Authorization: "Bearer test", "Content-Type": "application/json" }, body: JSON.stringify(body)
    }));
    return { status: response.status, data: await response.json() };
  };
  return { request, tables, calls: () => calls };
}

test("creates an exam across batches, hides answers and grades the completed attempt", async () => {
  const f = fixture();
  const start = await f.request({ mode: "exam", document_id: "doc", question_count: 8, text: "Lesson text" });
  assert.equal(start.status, 200);
  assert.equal(start.data.generated_count, 6);
  assert.equal(start.data.questions, undefined);
  const attemptId = start.data.attempt_id;
  const duplicate = await f.request({ mode: "exam-continue", attempt_id: attemptId, offset: 0, text: "Lesson text" });
  assert.equal(duplicate.data.generated_count, 6);
  assert.equal(f.calls(), 1);
  const finish = await f.request({ mode: "exam-continue", attempt_id: attemptId, offset: 6, text: "Lesson text" });
  assert.equal(finish.data.complete, true);
  assert.equal(finish.data.questions.length, 8);
  assert.deepEqual(Object.keys(finish.data.questions[0]).sort(), ["options", "question"]);
  const submitted = await f.request({ mode: "submit", attempt_id: attemptId, answers: [0, 0, -1, null] });
  assert.equal(submitted.data.correct, 2);
  assert.equal(submitted.data.score, 25);
  assert.equal(f.tables.quiz_results.length, 1);
  assert.equal(f.tables.exam_answer_keys.length, 0);
});

test("cancelling an unfinished generation leaves no scored attempt", async () => {
  const f = fixture();
  const start = await f.request({ mode: "exam", document_id: "doc", question_count: 12, text: "Lesson text" });
  const cancelled = await f.request({ mode: "exam-cancel", attempt_id: start.data.attempt_id });
  assert.equal(cancelled.data.cancelled, true);
  assert.equal(f.tables.exam_attempts.length, 0);
  assert.equal(f.tables.exam_answer_keys.length, 0);
  assert.equal(f.tables.quiz_results.length, 0);
});
