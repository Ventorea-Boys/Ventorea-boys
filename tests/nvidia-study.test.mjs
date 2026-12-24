import test from "node:test";
import assert from "node:assert/strict";
import { splitText, selectContext, readCompletion } from "../study-nvidia.mjs";

test("splitting preserves text and respects limits", () => {
  const input = "word ".repeat(100);
  const parts = splitText(input, 40);
  assert.ok(parts.every(part => part.length <= 40));
  assert.equal(parts.join(" "), input.trim());
});
test("short context is preserved and long context is bounded", () => {
  assert.equal(selectContext("short", "question"), "short");
  assert.ok(selectContext("biology ".repeat(10000), "biology").length <= 55000);
});
test("SSE handles split events and ignores reasoning", async () => {
  const chunks = [
    'data: {"choices":[{"delta":{"reasoning_content":"thought"}}]}\n\ndata: {"cho',
    'ices":[{"delta":{"content":"مرحبا"}}]}\n\n',
    'data: [DONE]\n\n'
  ];
  const response = new Response(new ReadableStream({
    start(controller) { for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk)); controller.close(); }
  }));
  assert.equal(await readCompletion(response), "مرحبا");
});
test("incomplete streams and server errors are reported", async () => {
  await assert.rejects(readCompletion(new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')));
  await assert.rejects(readCompletion(Response.json({error:"unavailable"},{status:503})), /unavailable/);
});

test("completion returns at the end marker even when the connection stays open", async () => {
  let canceled = false;
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'));
    },
    cancel() { canceled = true; }
  }));
  assert.equal(await readCompletion(response), "ok");
  assert.equal(canceled, true);
});
