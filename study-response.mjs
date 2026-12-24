const ICONS = {
  document: "M7 3h7l5 5v13H7z M14 3v6h5 M10 13h6 M10 17h6",
  check: "M5 12l4 4L19 6",
  copy: "M8 8h11v13H8z M5 16H3V3h11v2",
  alert: "M12 8v5 M12 17h.01 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18"
};

function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

let katexPromise;
function loadKatex() {
  if (!katexPromise) {
    const css = new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css";
      link.onload = resolve;
      link.onerror = reject;
      document.head.append(link);
    });
    katexPromise = Promise.all([import("https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.mjs"), css])
      .then(([module]) => module.default || module);
  }
  return katexPromise;
}

function readableMath(tex) {
  const subs = "₀₁₂₃₄₅₆₇₈₉", sups = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  return tex.replace(/\\(?:text|mathrm|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\(rightarrow|to|times|cdot|pm|leq|geq|neq|alpha|beta|gamma|pi|theta)\b/g, (_, name) =>
      ({rightarrow:"→",to:"→",times:"×",cdot:"·",pm:"±",leq:"≤",geq:"≥",neq:"≠",alpha:"α",beta:"β",gamma:"γ",pi:"π",theta:"θ"})[name])
    .replace(/_\{(\d+)\}|_(\d)/g, (_, a, b) => (a || b).replace(/\d/g, d => subs[Number(d)]))
    .replace(/\^\{(\d+)\}|\^(\d)/g, (_, a, b) => (a || b).replace(/\d/g, d => sups[Number(d)]))
    .replace(/\\(?:left|right)\b/g, "");
}

function mathNode(tex, display = false) {
  const node = element(display ? "div" : "span", "study-response-math" + (display ? " study-response-math-block" : ""));
  node.dir = "ltr";
  node.textContent = readableMath(tex);
  if (typeof window !== "undefined") {
    loadKatex().then(katex => {
      if (!node.isConnected) return;
      try { katex.render(tex, node, { displayMode: display, throwOnError: true, strict: "ignore" }); }
      catch { node.textContent = readableMath(tex); }
    }).catch(() => {});
  }
  return node;
}

function inline(parent, value) {
  const pattern = /(\$\$[^$\n]+?\$\$|\\\[[^\n]*?\\\]|\\\([^\n]*?\\\)|\$(?!\$)[^$\n]+\$|\*\*[^*\n]+\*\*|__[^_\n]+__|\x60[^\x60\n]+\x60|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    if (match.index > last) parent.append(document.createTextNode(value.slice(last, match.index)));
    const token = match[0];
    if (token.startsWith("$") || token.startsWith("\\[")) {
      parent.append(mathNode(token.slice(2, -2)));
    } else if (token.startsWith("\\(")) {
      parent.append(mathNode(token.slice(2, -2)));
    } else if (token.startsWith("$")) {
      const tex = token.slice(1, -1);
      if (/\\|[_^=+{}<>]|^[A-Za-z]$/.test(tex)) parent.append(mathNode(tex));
      else parent.append(document.createTextNode(token));
    } else if (token.startsWith("**") || token.startsWith("__")) {
      const strong = element("strong");
      inline(strong, token.slice(2, -2));
      parent.append(strong);
    } else if (token.startsWith("\x60")) {
      const code = element("code");
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else if (token.startsWith("*")) {
      const em = element("em");
      em.textContent = token.slice(1, -1);
      parent.append(em);
    } else {
      const linkParts = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      const link = element("a");
      link.textContent = linkParts[1];
      link.href = linkParts[2];
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      parent.append(link);
    }
    last = match.index + token.length;
  }
  if (last < value.length) parent.append(document.createTextNode(value.slice(last)));
}

const listMatch = line => line.match(/^(\s*)([-+*•]|\d+[.)]|[٠-٩]+[.)])\s+(.+)$/);
const fenceMatch = line => line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
const headingMatch = line => line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
const ruleMatch = line => /^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line);
const quoteMatch = line => /^\s*>\s?/.test(line);
const displayMathMatch = line => line.match(/^\s*(\$\$|\\\[)/);
const tableRule = line => /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
const cells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());
const ordered = marker => /[.)]$/.test(marker);
const numberValue = marker => Number(marker.slice(0, -1).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))) || 1;

function flowchartNode(source) {
  const tracks = String(source || "").split(/\\r?\\n/)
    .map(line => line.trim().replace(/^[-*]\\s+/, ""))
    .filter(Boolean)
    .map(line => line.split(/\\s*(?:-->|->|→)\\s*/).map(part => part.trim()).filter(Boolean));
  if (!tracks.length || tracks.length > 4 || tracks.some(track => track.length < 2 || track.length > 7)) return null;
  const figure = element("figure", "study-response-flow-figure");
  const caption = element("figcaption");
  caption.textContent = "مخطط بصري للفكرة";
  figure.append(caption);
  for (const track of tracks) {
    const flow = element("div", "study-response-flow");
    flow.setAttribute("role", "list");
    flow.setAttribute("aria-label", "مراحل مترابطة");
    track.forEach((label, index) => {
      const node = element("div", "study-response-flow-node");
      node.setAttribute("role", "listitem");
      const number = element("span", "study-response-flow-step");
      number.setAttribute("aria-hidden", "true");
      number.textContent = String(index + 1);
      const text = element("span");
      text.textContent = label;
      node.append(number, text);
      flow.append(node);
      if (index < track.length - 1) {
        const arrow = element("span", "study-response-flow-arrow");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "←";
        flow.append(arrow);
      }
    });
    figure.append(flow);
  }
  return figure;
}

export function renderStudyMarkdown(text, target) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const fragment = document.createDocumentFragment();
  const beginsBlock = index => {
    const line = lines[index] || "";
    return !line.trim() || fenceMatch(line) || headingMatch(line) || listMatch(line) ||
      ruleMatch(line) || quoteMatch(line) || displayMathMatch(line) || (line.includes("|") && tableRule(lines[index + 1] || ""));
  };

  function renderList(index, indent) {
    const first = listMatch(lines[index]);
    const isOrdered = ordered(first[2]);
    const list = element(isOrdered ? "ol" : "ul");
    if (isOrdered && numberValue(first[2]) !== 1) list.start = numberValue(first[2]);
    let i = index;
    while (i < lines.length) {
      const match = listMatch(lines[i]);
      if (!match || match[1].length !== indent || ordered(match[2]) !== isOrdered) break;
      const item = element("li");
      inline(item, match[3]);
      list.append(item);
      i++;
      while (i < lines.length) {
        const next = listMatch(lines[i]);
        if (!next || next[1].length <= indent) break;
        const nested = renderList(i, next[1].length);
        item.append(nested.list);
        i = nested.next;
      }
    }
    return { list, next: i };
  }

  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const math = displayMathMatch(line);
    if (math) {
      const parts = [];
      let j = i, closed = false;
      let rest = line.slice(math[0].length);
      while (j < lines.length && j - i < 24) {
        const dollar = rest.indexOf("$$"), bracket = rest.indexOf("\\]");
        const candidates = [
          ...(dollar >= 0 ? [{ at: dollar, length: 2 }] : []),
          ...(bracket >= 0 ? [{ at: bracket, length: 2 }] : [])
        ].sort((a, b) => a.at - b.at);
        if (candidates.length) {
          const close = candidates[0];
          parts.push(rest.slice(0, close.at));
          const tail = rest.slice(close.at + close.length);
          if (tail.trim()) { lines[j] = tail; i = j; }
          else i = j + 1;
          closed = true;
          break;
        }
        parts.push(rest);
        j++;
        if (j >= lines.length) break;
        rest = lines[j];
        if (headingMatch(rest) || listMatch(rest) || quoteMatch(rest) ||
            (!rest.trim() && parts.some(part => part.trim()))) break;
      }
      if (!closed) i = Math.max(i + 1, j);
      const tex = parts.join("\n").trim();
      if (tex) fragment.append(mathNode(tex, true));
      continue;
    }
    const fence = fenceMatch(line);
    if (fence) {
      const language = fence[2].trim().split(/\\s+/, 1)[0].toLowerCase();
      const content = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(fence[1])) content.push(lines[i++]);
      if (i < lines.length) i++;
      const source = content.join("\n");
      const visual = language === "flowchart" ? flowchartNode(source) : null;
      if (visual) fragment.append(visual);
      else {
        const pre = element("pre"), code = element("code");
        code.textContent = source;
        pre.dir = "ltr";
        pre.append(code);
        fragment.append(pre);
      }
      continue;
    }
    const heading = headingMatch(line);
    if (heading) {
      const node = element("h" + Math.min(6, heading[1].length + 1));
      inline(node, heading[2]);
      fragment.append(node);
      i++;
      continue;
    }
    if (ruleMatch(line)) { fragment.append(element("hr")); i++; continue; }
    if (quoteMatch(line)) {
      const quote = element("blockquote"), p = element("p"), content = [];
      while (i < lines.length && quoteMatch(lines[i])) content.push(lines[i++].replace(/^\s*>\s?/, ""));
      inline(p, content.join(" "));
      quote.append(p);
      fragment.append(quote);
      continue;
    }
    const list = listMatch(line);
    if (list) {
      const parsed = renderList(i, list[1].length);
      fragment.append(parsed.list);
      i = parsed.next;
      continue;
    }
    if (line.includes("|") && tableRule(lines[i + 1] || "")) {
      const wrapper = element("div", "study-response-table"), table = element("table");
      const head = element("thead"), row = element("tr");
      for (const value of cells(line)) { const th = element("th"); th.scope = "col"; inline(th, value); row.append(th); }
      head.append(row);
      table.append(head);
      const body = element("tbody");
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        const tr = element("tr");
        for (const value of cells(lines[i++])) { const td = element("td"); inline(td, value); tr.append(td); }
        body.append(tr);
      }
      table.append(body);
      wrapper.append(table);
      fragment.append(wrapper);
      continue;
    }
    const paragraph = [line.trim()];
    i++;
    while (i < lines.length && !beginsBlock(i)) paragraph.push(lines[i++].trim());
    const p = element("p");
    inline(p, paragraph.join(" "));
    fragment.append(p);
  }
  target.replaceChildren(fragment);
}

export function createStudyResponse(root, options = {}) {
  root.classList.add("study-response");
  root.removeAttribute("aria-live");
  root.replaceChildren();
  const meta = element("div", "study-response-meta");
  const status = element("div", "study-response-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const indicator = element("span", "study-response-indicator");
  indicator.setAttribute("aria-hidden", "true");
  const label = element("span", "study-response-label");
  status.append(indicator, label);
  const copy = element("button", "study-response-copy");
  copy.type = "button";
  copy.append(icon("copy"), document.createTextNode("نسخ"));
  const feedback = element("span", "study-response-feedback");
  feedback.setAttribute("role", "status");
  meta.append(status, copy, feedback);
  const empty = element("div", "study-response-empty");
  const emptyIcon = element("span", "study-response-empty-icon");
  emptyIcon.append(icon("document"));
  const emptyLabel = element("span");
  empty.append(emptyIcon, emptyLabel);
  const skeleton = element("div", "study-response-skeleton");
  skeleton.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i++) skeleton.append(element("span"));
  const body = element("div", "study-response-body");
  body.dir = "auto";
  root.append(meta, empty, skeleton, body);

  let latest = "", pending = null, feedbackTimer;
  const defaultEmpty = options.emptyText || "ستظهر إجابة المساعد هنا.";
  const stopRender = () => { if (pending !== null) { clearTimeout(pending); pending = null; } };
  const render = () => { pending = null; renderStudyMarkdown(latest, body); };
  const setStatus = (state, message) => {
    root.dataset.state = state;
    if (label.textContent !== message) label.textContent = message;
    indicator.replaceChildren();
    if (state === "complete") indicator.append(icon("check"));
    if (state === "error") indicator.append(icon("alert"));
  };
  const reset = (message = defaultEmpty) => {
    stopRender();
    latest = "";
    body.replaceChildren();
    body.hidden = true;
    body.removeAttribute("aria-busy");
    meta.hidden = true;
    skeleton.hidden = true;
    empty.hidden = false;
    emptyLabel.textContent = message;
    root.dataset.state = "empty";
  };
  const start = (message = "جارٍ الاتصال بالمساعد...") => {
    reset();
    empty.hidden = true;
    meta.hidden = false;
    copy.hidden = true;
    feedback.textContent = "";
    skeleton.hidden = false;
    body.setAttribute("aria-busy", "true");
    setStatus("loading", message);
  };
  const progress = message => {
    if (root.dataset.state === "loading") label.textContent = message;
  };
  const update = text => {
    if (!text) return;
    latest = text;
    if (root.dataset.state !== "streaming") {
      setStatus("streaming", "جارٍ كتابة الرد...");
      skeleton.hidden = true;
      body.hidden = false;
    }
    if (pending === null) pending = setTimeout(render, 80);
  };
  const finish = text => {
    stopRender();
    latest = text || latest;
    if (latest) render();
    body.hidden = !latest;
    body.removeAttribute("aria-busy");
    empty.hidden = true;
    skeleton.hidden = true;
    meta.hidden = false;
    copy.hidden = !latest;
    setStatus("complete", "اكتمل الرد");
  };
  const fail = message => {
    stopRender();
    if (latest) render();
    body.hidden = !latest;
    body.removeAttribute("aria-busy");
    empty.hidden = true;
    skeleton.hidden = true;
    meta.hidden = false;
    copy.hidden = !latest;
    setStatus("error", message || "تعذر إكمال الرد.");
  };
  const custom = callback => {
    stopRender();
    latest = "";
    body.replaceChildren();
    body.hidden = false;
    body.removeAttribute("aria-busy");
    skeleton.hidden = true;
    empty.hidden = true;
    meta.hidden = false;
    copy.hidden = true;
    setStatus("complete", "اكتمل الطلب");
    callback(body);
  };
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(body.innerText || latest);
      feedback.textContent = "تم النسخ";
    } catch {
      feedback.textContent = "تعذر النسخ";
    }
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback.textContent = ""; }, 2500);
  });
  reset();
  return { start, progress, update, finish, fail, reset, custom };
}
