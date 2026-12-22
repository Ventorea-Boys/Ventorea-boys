/* EFHAM Neo AI. Model inference runs in the user's browser with WebLLM/WebGPU. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
  const SUPABASE_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";
  const DEFAULT_MODEL = "Qwen2.5-1.5B-Instruct-q4f32_1-MLC";
  const MODELS = [
    { id: DEFAULT_MODEL, label: "Qwen2.5 1.5B" },
    { id: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC", label: "Qwen2.5 0.5B" }
  ];
  const SYSTEM_PROMPT = `You are Neo AI, an educational assistant inside EFHAM (افهم), an Egyptian student learning platform.
Help students understand lessons, summarize study material, answer study questions, and guide them around EFHAM features.
Use the language of the student's message. For Arabic, use clear, friendly Egyptian Arabic. For English, use simple English.
Be accurate, concise, and organized. Explain concepts step by step when needed. If lesson context is supplied, prioritize it and do not invent details from it.
Never ask for passwords, verification codes, API keys, or payment card details. Say you are an AI assistant when asked.`;

  function init() {
    if (document.getElementById("efham-support-launcher")) return;
    if (!window.SupabaseClient && window.supabase?.createClient) {
      window.SupabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }

    const launcher = document.createElement("button");
    launcher.id = "efham-support-launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-label", "Open Neo AI");
    launcher.setAttribute("aria-expanded", "false");
    launcher.title = "Neo AI";
    launcher.textContent = "💬";

    const panel = document.createElement("section");
    panel.id = "efham-support-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Neo AI");
    panel.innerHTML = `
      <header class="efham-support-head">
        <div class="efham-support-avatar">🤖</div>
        <div class="efham-support-head-copy"><strong>Neo AI</strong><small>مساعدك الذكي في منصة إفهم</small></div>
        <button class="efham-support-close" type="button" aria-label="Close">×</button>
      </header>
      <div class="efham-support-messages" aria-live="polite">
        <div class="efham-support-message bot">أهلًا بك! أنا Neo AI، مساعدك الدراسي في إفهم. أقدر أشرح الدروس وأساعدك في المذاكرة بالعربي والإنجليزي.</div>
      </div>
      <div class="efham-support-suggestions">
        <button type="button" data-question="اشرح لي طريقة المذاكرة الفعالة">نصائح للمذاكرة</button>
        <button type="button" data-question="إزاي أستخدم منصة إفهم؟">استخدام إفهم</button>
      </div>
      <div class="efham-support-compose">
        <select class="efham-support-model" aria-label="AI model">
          ${MODELS.map(model => `<option value="${model.id}">${model.label}</option>`).join("")}
        </select>
        <input type="text" maxlength="1500" placeholder="اكتب سؤالك..." aria-label="Message Neo AI">
        <button type="button" aria-label="Send">➤</button>
      </div>
      <div class="efham-support-note">الردود تُولّد على جهازك باستخدام WebGPU. تنزيل النموذج يحتاج اتصالًا بالإنترنت أول مرة.</div>`;
    document.body.append(launcher, panel);

    const messagesNode = panel.querySelector(".efham-support-messages");
    const input = panel.querySelector("input");
    const sendButton = panel.querySelector(".efham-support-compose button");
    const closeButton = panel.querySelector(".efham-support-close");
    const modelSelect = panel.querySelector(".efham-support-model");
    let history = [];
    let busy = false;
    let worker = null;
    let requestId = 0;
    let activeRequest = null;
    let loadedModel = null;

    const toggle = open => {
      panel.classList.toggle("open", open);
      launcher.setAttribute("aria-expanded", String(open));
      if (open) input.focus();
    };
    const addMessage = (text, type) => {
      const node = document.createElement("div");
      node.className = "efham-support-message " + type;
      node.textContent = text;
      messagesNode.appendChild(node);
      messagesNode.scrollTop = messagesNode.scrollHeight;
      return node;
    };
    const ensureWorker = () => {
      if (worker) return worker;
      if (!("gpu" in navigator)) throw new Error("WebGPU is unavailable in this browser or device. Try a recent Chrome or Edge browser with GPU support.");
      worker = new Worker(new URL("./ai-worker.js", document.currentScript?.src || location.href), { type: "module" });
      worker.onmessage = event => {
        const data = event.data || {};
        if (!activeRequest || data.id !== activeRequest.id) return;
        if (data.type === "progress") {
          activeRequest.node.textContent = data.text || "Loading AI model…";
        } else if (data.type === "token") {
          activeRequest.answer += data.token;
          activeRequest.node.textContent = activeRequest.answer;
          messagesNode.scrollTop = messagesNode.scrollHeight;
        } else if (data.type === "ready") {
          loadedModel = data.model;
          activeRequest.resolve(true);
          activeRequest = null;
        } else if (data.type === "done") {
          activeRequest.resolve(data.answer);
          activeRequest = null;
        } else if (data.type === "error") {
          activeRequest.reject(new Error(data.error));
          activeRequest = null;
        }
      };
      worker.onerror = event => {
        if (activeRequest) {
          activeRequest.reject(new Error(event.message || "AI worker failed to start."));
          activeRequest = null;
        }
      };
      return worker;
    };
    const workerRequest = (type, payload, node) => new Promise((resolve, reject) => {
      const id = ++requestId;
      activeRequest = { id, resolve, reject, node, answer: "" };
      ensureWorker().postMessage({ id, type, ...payload });
    });
    const checkLogin = async () => {
      const client = window.SupabaseClient;
      if (!client) throw new Error("تعذر تحميل تسجيل الدخول. حدّث الصفحة وحاول مرة أخرى.");
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session?.access_token) throw new Error("سجّل دخولك أولًا لاستخدام Neo AI.");
      return true;
    };
    const send = async value => {
      const message = String(value || input.value).trim();
      if (!message || busy) return;
      input.value = "";
      addMessage(message, "user");
      busy = true;
      sendButton.disabled = true;
      const pending = addMessage("جارٍ تجهيز الذكاء الاصطناعي المحلي…", "bot");
      try {
        await checkLogin();
        const selectedModel = modelSelect.value;
        if (loadedModel !== selectedModel) {
          await workerRequest("load", { model: selectedModel }, pending);
        }
        const conversation = [
          { role: "system", content: SYSTEM_PROMPT },
          ...history.slice(-8).map(item => ({ role: item.role === "model" ? "assistant" : "user", content: item.text })),
          { role: "user", content: message }
        ];
        pending.textContent = "";
        const answer = await workerRequest("chat", { messages: conversation }, pending);
        const finalAnswer = String(answer || pending.textContent || "").trim();
        if (!finalAnswer) throw new Error("لم يصل رد. حاول مرة أخرى.");
        history.push({ role: "user", text: message }, { role: "model", text: finalAnswer });
        if (history.length > 8) history = history.slice(-8);
        pending.textContent = finalAnswer;
      } catch (error) {
        pending.textContent = error.message || "حدث خطأ أثناء تشغيل الذكاء الاصطناعي.";
      } finally {
        busy = false;
        sendButton.disabled = false;
        messagesNode.scrollTop = messagesNode.scrollHeight;
        input.focus();
      }
    };

    launcher.addEventListener("click", () => toggle(!panel.classList.contains("open")));
    closeButton.addEventListener("click", () => toggle(false));
    sendButton.addEventListener("click", () => send());
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); }
    });
    panel.querySelectorAll("[data-question]").forEach(button => button.addEventListener("click", () => send(button.dataset.question)));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && panel.classList.contains("open")) toggle(false);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();