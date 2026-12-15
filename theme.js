/* EFHAM dashboard appearance settings. Stored per signed-in student on this device. */
(() => {
  const STORAGE_PREFIX = "efham-appearance:";
  const DEFAULTS = { mode: "dark", accent: "#3478f6" };
  const PRESETS = ["#3478f6", "#8b5cf6", "#10b981", "#ef4444", "#f59e0b", "#ec4899"];
  const userKey = "shared";

  const validColor = value => /^#[0-9a-f]{6}$/i.test(value || "");
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + userKey) || "null");
      return {
        mode: saved?.mode === "light" ? "light" : "dark",
        accent: validColor(saved?.accent) ? saved.accent : DEFAULTS.accent
      };
    } catch (_) { return { ...DEFAULTS }; }
  };
  const save = settings => {
    try { localStorage.setItem(STORAGE_PREFIX + userKey, JSON.stringify(settings)); } catch (_) {}
  };
  const apply = settings => {
    document.documentElement.dataset.theme = settings.mode;
    document.documentElement.style.setProperty("--dash-primary", settings.accent);
    document.documentElement.style.setProperty("--primary", settings.accent);
    document.documentElement.style.setProperty("--dash-primary-hover", settings.accent);
    document.documentElement.style.setProperty("--primary-hover", settings.accent);
    document.documentElement.style.setProperty("--primary-light", settings.accent);
    document.documentElement.style.setProperty("--dash-accent-soft", settings.accent + "26");
    document.documentElement.style.setProperty("--dash-accent-glow", settings.accent + "35");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = settings.mode === "light" ? "#f3f6fc" : "#080f1e";
    document.querySelectorAll("[data-theme-mode]").forEach(el => {
      el.setAttribute("aria-pressed", String(el.dataset.themeMode === settings.mode));
    });
    document.querySelectorAll("[data-accent]").forEach(el => {
      el.setAttribute("aria-pressed", String(el.dataset.accent.toLowerCase() === settings.accent.toLowerCase()));
    });
    const custom = document.getElementById("customAccentColor");
    if (custom) custom.value = settings.accent;
  };
  const update = patch => {
    const next = { ...read(), ...patch };
    if (!validColor(next.accent)) next.accent = DEFAULTS.accent;
    save(next);
    apply(next);
  };

  function init() {
    apply(read());

    document.querySelectorAll("[data-theme-mode]").forEach(button => {
      button.addEventListener("click", () => update({ mode: button.dataset.themeMode }));
    });
    document.querySelectorAll("[data-accent]").forEach(button => {
      button.addEventListener("click", () => update({ accent: button.dataset.accent }));
    });
    const custom = document.getElementById("customAccentColor");
    if (custom) custom.addEventListener("input", event => update({ accent: event.target.value }));
    const reset = document.getElementById("resetAppearance");
    if (reset) reset.addEventListener("click", () => update({ ...DEFAULTS }));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();