/* Public Neo AI support chat. No account required. */
(() => {
  const init = () => {
    if (document.getElementById("efham-support-launcher")) return;
    const launcher = document.createElement("button");
    launcher.id = "efham-support-launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-label", "افتح Neo AI");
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
        <button class="efham-support-close" type="button" aria-label="إغلاق">×</button>
      </header>
      <div class="efham-support-messages" aria-live="polite">
        <div class="efham-support-message bot">أهلًا بك! تقدر تستخدم Neo AI من غير تسجيل دخول. أساعدك في استخدام إفهم وحل مشكلات المنصة. تحب أساعدك في إيه؟</div>
      </div>
      <div class="efham-support-suggestions">
        <button type="button" data-question="مش عارف أسجل الدخول">مشكلة في الدخول</button>
        <button type="button" data-question="إزاي أعدل الملف الشخصي؟">تعديل الملف الشخصي</button>
        <button type="button" data-question="مش عارف أوصل للاختبارات">الاختبارات</button>
      </div>
      <div class="efham-support-compose">
        <input type="text" maxlength="1500" placeholder="اكتب سؤالك عن استخدام إفهم..." aria-label="اكتب رسالتك">
        <button type="button" aria-label="إرسال">➤</button>
      </div>
      <div class="efham-support-note">Neo AI مخصص للمساعدة في استخدام المنصة فقط. لا ترسل كلمة مرور أو رمز تحقق أو معلومات خاصة.</div>`;
    document.body.append(launcher, panel);

    const messages = panel.querySelector(".efham-support-messages");
    const input = panel.querySelector("input");
    const sendButton = panel.querySelector(".efham-support-compose button");
    const closeButton = panel.querySelector(".efham-support-close");
    const history = [];
    let busy = false;

    const toggle = open => {
      panel.classList.toggle("open", open);
      launcher.setAttribute("aria-expanded", String(open));
      if (open) input.focus();
    };
    const addMessage = (text, type) => {
      const node = document.createElement("div");
      node.className = "efham-support-message " + type;
      node.textContent = text;
      messages.appendChild(node);
      messages.scrollTop = messages.scrollHeight;
    };
    const send = async value => {
      const message = String(value || input.value).trim();
      if (!message || busy) return;
      input.value = "";
      addMessage(message, "user");
      busy = true;
      sendButton.disabled = true;
      const pending = document.createElement("div");
      pending.className = "efham-support-message bot";
      pending.textContent = "جاري كتابة الرد...";
      messages.appendChild(pending);
      messages.scrollTop = messages.scrollHeight;
      try {
        if (!navigator.onLine) throw new Error("Neo AI يحتاج إلى اتصال بالإنترنت. يمكنك متابعة استخدام الصفحات المحفوظة دون إنترنت.");
        const response = await fetch("/api/support-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, history })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "تعذر إرسال رسالتك.");
        const answer = String(result.answer || "").trim();
        if (!answer) throw new Error("لم يصل رد. حاول مرة أخرى.");
        history.push({ role: "user", text: message }, { role: "model", text: answer });
        if (history.length > 8) history.splice(0, history.length - 8);
        pending.textContent = answer;
      } catch (error) {
        pending.textContent = error.message || "حدث خطأ. حاول مرة أخرى.";
      } finally {
        busy = false;
        sendButton.disabled = false;
        messages.scrollTop = messages.scrollHeight;
        input.focus();
      }
    };

    launcher.addEventListener("click", () => toggle(!panel.classList.contains("open")));
    closeButton.addEventListener("click", () => toggle(false));
    sendButton.addEventListener("click", () => send());
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); }
    });
    panel.querySelectorAll("[data-question]").forEach(button => {
      button.addEventListener("click", () => send(button.dataset.question));
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && panel.classList.contains("open")) toggle(false);
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
