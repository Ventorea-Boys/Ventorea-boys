import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../api/summarize-pdf.js", import.meta.url), "utf8");
const { default: handler } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test("PDF summary verifies ownership and restricts server-side downloads", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  const calls = [];
  let reportOversizedPdf = false;
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    calls.push({ url, options });
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "student-1" }), { status: 200 });
    }
    if (url.includes("/storage/v1/object/sign/study-pdfs/")) {
      if (reportOversizedPdf) {
        return new Response(null, {
          status: 200,
          headers: { "content-length": String(100 * 1024 * 1024 + 1) }
        });
      }
      return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
    }
    if (url.includes("generativelanguage.googleapis.com")) {
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: "Summary" }, { text: "continued" }] } }]
      }), { status: 200 });
    }
    throw new Error("Unexpected outbound request: " + url);
  };

  try {
    const unauthenticated = createResponse();
    await handler({ method: "POST", headers: {}, body: {} }, unauthenticated);
    assert.equal(unauthenticated.statusCode, 401);
    assert.equal(calls.length, 0);

    const externalUrl = createResponse();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer test-token" },
      body: { pdfUrl: "https://example.com/document.pdf", mimeType: "application/pdf" }
    }, externalUrl);
    assert.equal(externalUrl.statusCode, 400);
    assert.equal(calls.length, 1);

    calls.length = 0;
    const anotherUsersFile = createResponse();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer test-token" },
      body: {
        pdfUrl: "https://vxvedvozfyjgyvwutjdr.supabase.co/storage/v1/object/sign/study-pdfs/student-2/lesson.pdf?token=signed",
        mimeType: "application/pdf"
      }
    }, anotherUsersFile);
    assert.equal(anotherUsersFile.statusCode, 400);
    assert.equal(calls.length, 1);

    calls.length = 0;
    reportOversizedPdf = true;
    const oversizedFile = createResponse();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer test-token" },
      body: {
        pdfUrl: "https://vxvedvozfyjgyvwutjdr.supabase.co/storage/v1/object/sign/study-pdfs/student-1/lesson.pdf?token=signed",
        mimeType: "application/pdf"
      }
    }, oversizedFile);
    assert.equal(oversizedFile.statusCode, 413);
    assert.equal(calls.length, 2);

    calls.length = 0;
    reportOversizedPdf = false;
    const validRequest = createResponse();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer test-token" },
      body: {
        pdfUrl: "https://vxvedvozfyjgyvwutjdr.supabase.co/storage/v1/object/sign/study-pdfs/student-1/lesson.pdf?token=signed",
        mimeType: "application/pdf",
        language: "English"
      }
    }, validRequest);
    assert.equal(validRequest.statusCode, 200);
    assert.equal(validRequest.body.summary, "Summary\ncontinued");
    assert.equal(calls.length, 3);
    assert.equal(calls[1].options.redirect, "error");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
