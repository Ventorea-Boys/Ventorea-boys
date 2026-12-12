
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
                throw new Error("نظام تسجيل الدخول مش متاح حالياً.");
            }

            const user = await Auth.getCurrentUser();

            if (user) {

                // Logged-in student
                if (loginButton) loginButton.classList.add("hidden");

                if (registerButton) registerButton.classList.add("hidden");

                if (dashboardButton) {
                    dashboardButton.classList.remove("hidden");
                    dashboardButton.href = "dashboard.html";
                    dashboardButton.textContent = "لوحة التحكم";
                }

                if (heroButton) {
                    heroButton.href = "dashboard.html";
                    heroButton.textContent = "افتح لوحة التحكم ←";
                }

                if (ctaButton) {
                    ctaButton.href = "dashboard.html";
                    ctaButton.textContent = "روح للوحة التحكم ←";
                }

            } else {

                // Visitor
                if (loginButton) loginButton.classList.remove("hidden");

                if (registerButton) registerButton.classList.remove("hidden");

                if (dashboardButton) dashboardButton.classList.add("hidden");

                if (heroButton) {
                    heroButton.href = "register.html";
                }

                if (ctaButton) {
                    ctaButton.href = "register.html";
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

    // Highlight active navigation link
    function setupNavigation() {

        const links = document.querySelectorAll(".navbar-links a");

        links.forEach(link => {

            link.addEventListener("click", () => {

                links.forEach(item => item.classList.remove("active"));

                link.classList.add("active");

            });

        });

    }

    // Initialize homepage
    async function init() {

        setupLanguage();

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
