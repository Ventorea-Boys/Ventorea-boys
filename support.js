/* Efham Smart Support chat. Uses the signed-in Supabase session. */
(() => {
  const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
  const SUPABASE_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";
  const init = () => {
    if (document.getElementById("efham-support-launcher")) return;
    if (!window.SupabaseClient && window.supabase?.createClient) {
      window.SupabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }

    const launcher = document.createElement("button");
    launcher.id = "efham-support-launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-label", "افتح الدعم الذكي");
    launcher.setAttribute("aria-expanded", "false");
    launcher.title = "الدعم الذكي";
    launcher.textContent = "💬";

    const panel = document.createElement("section");
    panel.id = "efham-support-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "الدعم الذكي");
    panel.innerHTML = `
      <header class="efham-support-head">
        <div class="efham-support-avatar">🤖</div>
        <div class="efham-support-head-copy"><strong>الدعم الذكي</strong><small>مساعدك لاستخدام منصة إفهم</small></div>
        <button class="efham-support-close" type="button" aria-label="إغلاق">×</button>
      </header>
      <div class="efham-support-messages" aria-live="polite">
        <div class="efham-support-message bot">أهلًا بك! أنا مساعد الدعم الذكي في إفهم. أقدر أساعدك في تسجيل الدخول، الملف الشخصي، الاختبارات، أو حل مشكلات المنصة. تحب أساعدك في إيه؟</div>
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
      <div class="efham-support-note">الدعم الذكي مخصص للمساعدة في استخدام المنصة فقط.</div>`;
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
        if (!navigator.onLine) throw new Error("الدعم الذكي يحتاج إلى اتصال بالإنترنت. يمكنك متابعة استخدام الصفحات المحفوظة دون إنترنت.");
        const client = window.SupabaseClient;
        if (!client) throw new Error("تعذر تحميل خدمة تسجيل الدخول. حدّث الصفحة وحاول مرة أخرى.");
        const getAccessToken = async () => {
          const { data, error } = await client.auth.getSession();
          if (error) throw error;
          if (data.session?.access_token) return data.session.access_token;

          const refreshed = await client.auth.refreshSession();
          if (refreshed.error) throw refreshed.error;
          const token = refreshed.data.session?.access_token;
          if (!token) throw new Error("سجّل دخولك أولًا، ثم افتح الدعم الذكي مرة أخرى.");
          return token;
        };

        const request = accessToken => fetch("/api/support-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
          body: JSON.stringify({ message, history })
        });

        let response = await request(await getAccessToken());
        if (response.status === 401) {
          // Supabase may have rotated the refresh token or updated the session
          // after getSession returned. Refresh once, then read the stored session
          // again to ensure the retry uses the latest access token.
          const refreshed = await client.auth.refreshSession();
          if (refreshed.error) {
            throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى ثم جرّب الدعم الذكي.");
          }
          const freshToken = await getAccessToken();
          response = await request(freshToken);
        }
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
