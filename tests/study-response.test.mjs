import test from "node:test";
import assert from "node:assert/strict";
import { createStudyResponse, renderStudyMarkdown } from "../study-response.mjs";

class Node {
  constructor(tag, value = "") {
    this.tag = tag;
    this.value = value;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.hidden = false;
    this.classList = { add: name => { this.className = (this.className || "") + " " + name; } };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; this.value = ""; }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  addEventListener() {}
  set textContent(value) { this.value = String(value); this.children = []; }
  get textContent() { return this.value + this.children.map(child => child.textContent).join(""); }
}
globalThis.document = {
  createElement: tag => new Node(tag),
  createElementNS: (_, tag) => new Node(tag),
  createTextNode: text => new Node("#text", text),
  createDocumentFragment: () => new Node("#fragment")
};
function tags(node) { return [node.tag, ...node.children.flatMap(tags)]; }

test("renders headings, lists, tables and code", () => {
  const root = new Node("div");
  renderStudyMarkdown([
    "# الدرس", "فقرة **مهمة**.", "", "١. أولاً", "٢. ثانيًا", "",
    "| المفهوم | المعنى |", "| --- | --- |", "| الأرض | كوكب |", "",
    "\x60\x60\x60js", "const x = 1;", "\x60\x60\x60"
  ].join("\n"), root);
  const found = tags(root);
  for (const tag of ["h2", "strong", "ol", "li", "table", "th", "td", "pre", "code"])
    assert.ok(found.includes(tag), tag);
  assert.match(root.textContent, /المفهوم/);
});

test("response moves from loading to streaming and completion", () => {
  const root = new Node("div");
  const view = createStudyResponse(root);
  assert.equal(root.dataset.state, "empty");
  view.start("جارٍ التحميل");
  assert.equal(root.dataset.state, "loading");
  view.progress("جارٍ قراءة الملف");
  view.update("**مرحبا**");
  assert.equal(root.dataset.state, "streaming");
  view.finish("**مرحبا** بالعالم");
  assert.equal(root.dataset.state, "complete");
  assert.match(root.textContent, /مرحبا بالعالم/);
  view.start();
  view.fail("تعذر الاتصال");
  assert.equal(root.dataset.state, "error");
  view.reset();
  assert.equal(root.dataset.state, "empty");
});

test("formats inline and displayed equations with readable fallbacks", () => {
  const root = new Node("div");
  renderStudyMarkdown("الماء $H_2O$.\n\n$$6CO_2 + 6H_2O$$", root);
  assert.match(root.textContent, /H₂O/);
  assert.match(root.textContent, /CO₂/);
  assert.ok(tags(root).includes("span"));
});

test("mixed or missing math delimiters preserve following sections", () => {
  const root = new Node("div");
  renderStudyMarkdown("\\[\nCO_2 + H_2O$$\n\n## الشرح\n- **$CO_2$**", root);
  assert.ok(tags(root).includes("h3"));
  assert.ok(tags(root).includes("li"));
  assert.match(root.textContent, /الشرح/);
  assert.match(root.textContent, /CO₂/);
});
