
/* ========================================
   STUDYHUB EGYPT
   HOMEPAGE CONTROLLER
   100% OFFLINE
======================================== */

const StudyHubHome = (() => {

    // Detect website language
    const language = document.documentElement.lang || "en";

    const isArabic = language.toLowerCase().startsWith("ar");

    // Configure page direction
    function setupLanguage() {
        document.documentElement.dir = isArabic ? "rtl" : "ltr";
    }

    // Mobile navigation
    function setupMobileNavigation() {

        const menuButton = document.getElementById("mobileNavButton");
        const navbarLinks = document.getElementById("navbarLinks");

        if (!menuButton || !navbarLinks) return;

        menuButton.addEventListener("click", () => {

            const isOpen = navbarLinks.classList.toggle("open");

            menuButton.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

            menuButton.textContent = isOpen ? "✕" : "☰";

        });

        // Close menu after clicking a navigation link
        navbarLinks.querySelectorAll("a").forEach(link => {

            link.addEventListener("click", () => {

                navbarLinks.classList.remove("open");

                menuButton.setAttribute("aria-expanded", "false");

                menuButton.textContent = "☰";

            });

        });

        // Close menu when clicking outside
        document.addEventListener("click", event => {

            if (
                !navbarLinks.contains(event.target) &&
                !menuButton.contains(event.target)
            ) {

                navbarLinks.classList.remove("open");

                menuButton.setAttribute("aria-expanded", "false");

                menuButton.textContent = "☰";

            }

        });

    }

    // Homepage account buttons
    async function setupAuthentication() {

        const loginButton = document.getElementById("loginButton");
        const registerButton = document.getElementById("registerButton");
        const dashboardButton = document.getElementById("dashboardButton");

        const heroButton = document.getElementById("heroStartButton");
        const ctaButton = document.getElementById("ctaButton");

        try {

            if (!window.Auth) {
                throw new Error("نظام تسجيل الدخول غير متاح حاليًا.");
            }

            const user = await Auth.getCurrentUser();

            if (user) {

                // Logged-in student
                if (loginButton) loginButton.classList.add("hidden");

                if (registerButton) registerButton.classList.add("hidden");

                if (dashboardButton) {
                    dashboardButton.classList.remove("hidden");
                    dashboardButton.href = "./dashboard";
                    dashboardButton.textContent = "لوحة التحكم";
                }

                if (heroButton) {
                    heroButton.href = "./dashboard";
                    heroButton.textContent = "افتح لوحة التحكم ←";
                }

                if (ctaButton) {
                    ctaButton.href = "./dashboard";
                    ctaButton.textContent = "روح للوحة التحكم ←";
                }

            } else {

                // Visitor
                if (loginButton) loginButton.classList.remove("hidden");

                if (registerButton) registerButton.classList.remove("hidden");

                if (dashboardButton) dashboardButton.classList.add("hidden");

                if (heroButton) {
                    heroButton.href = "./register";
                }

                if (ctaButton) {
                    ctaButton.href = "./register";
                }

            }

        } catch (error) {

            console.error("Homepage authentication error:", error);

            // Keep registration available if authentication fails
            if (loginButton) loginButton.classList.remove("hidden");

            if (registerButton) registerButton.classList.remove("hidden");

            if (dashboardButton) dashboardButton.classList.add("hidden");

        }

    }

    // Resolve clean landing routes, including Pages and offline fallback hints

    function getCleanLandingRoute() {

        const pathRoute = window.location.pathname.replace(/\/+$/, "").split("/").pop();
        const queryRoute = new URLSearchParams(window.location.search).get("clean-route");
        let savedRoute = "";

        try {
            savedRoute = sessionStorage.getItem("studyhub-clean-route") || "";
        } catch (error) {}

        for (const route of [pathRoute, queryRoute, savedRoute]) {
            if (route === "aboutus") return "about";
            if (route === "features" || route === "about") return route;
        }

        return "";

    }

    // Highlight the current clean route in the homepage navigation

    function setupNavigation() {

        const links = document.querySelectorAll(".navbar-links a");
        const cleanRoute = getCleanLandingRoute();
        const currentPath = cleanRoute
            ? (cleanRoute === "about" ? "/aboutus" : "/" + cleanRoute)
            : window.location.pathname.replace(/\/+$/, "") || "/";

        links.forEach(link => {

            const linkPath = new URL(link.getAttribute("href"), window.location.href)
                .pathname.replace(/\/+$/, "") || "/";

            link.classList.toggle("active", linkPath === currentPath);

        });

    }

    // Open homepage sections through clean routes without URL fragments

    function setupCleanSectionRoute() {

        const route = getCleanLandingRoute();
        const sectionId = { features: "features", about: "about" }[route];

        if (!sectionId) return;

        requestAnimationFrame(() => {
            document.getElementById(sectionId)?.scrollIntoView({ block: "start" });
            try { sessionStorage.removeItem("studyhub-clean-route"); } catch (error) {}
        });

    }

    // Persistent light and dark appearance
    function setupThemeToggle() {
        const button = document.getElementById("themeToggle");
        if (!button) return;
        const root = document.documentElement;

        function applyTheme(theme) {
            const isLight = theme === "light";
            root.dataset.theme = isLight ? "light" : "dark";
            button.textContent = isLight ? "🌙" : "☀️";
            button.setAttribute("aria-pressed", String(isLight));
            button.setAttribute("aria-label", isLight ? "تفعيل الوضع الداكن" : "تفعيل الوضع الفاتح");
            button.title = isLight ? "تفعيل الوضع الداكن" : "تفعيل الوضع الفاتح";
            const themeColor = document.querySelector('meta[name="theme-color"]');
            if (themeColor) themeColor.content = isLight ? "#f5f7fc" : "#080f1e";
        }

        let savedTheme = "dark";
        try { savedTheme = localStorage.getItem("efham-theme") || "dark"; } catch (error) {}
        applyTheme(savedTheme);

        button.addEventListener("click", () => {
            const nextTheme = root.dataset.theme === "light" ? "dark" : "light";
            applyTheme(nextTheme);
            try { localStorage.setItem("efham-theme", nextTheme); } catch (error) {}
        });
    }

    // Initialize homepage
    function setupContactForm() {
        const form = document.getElementById("contactForm");
        if (!form) return;

        form.addEventListener("submit", event => {
            event.preventDefault();
            const name = document.getElementById("contactName").value.trim();
            const email = document.getElementById("contactEmail").value.trim();
            const message = document.getElementById("contactMessage").value.trim();
            const status = document.getElementById("contactStatus");
            const subject = encodeURIComponent("رسالة من موقع إفهم");
            const body = encodeURIComponent(`الاسم: ${name}\nالبريد الإلكتروني: ${email}\n\nالرسالة:\n${message}`);
            status.textContent = "افتح تطبيق البريد واضغط إرسال لإتمام التواصل.";
            window.location.href = `mailto:ventorea.boys.support@gmail.com?subject=${subject}&body=${body}`;
        });
    }

    async function init() {

        setupLanguage();

        setupThemeToggle();

        setupCleanSectionRoute();

        setupContactForm();

        setupMobileNavigation();

        setupNavigation();

        await setupAuthentication();

        console.log("StudyHub homepage initialized.");

    }

    return {
        init
    };

})();

// Start homepage
document.addEventListener("DOMContentLoaded", () => {
    StudyHubHome.init();
});

// Global access
window.StudyHubHome = StudyHubHome;
