
/* ========================================
   STUDYHUB EGYPT
   OFFLINE MANAGER
   100% OFFLINE SUPPORT
======================================== */

const StudyHubOffline = (() => {

    let notification = null;
    let notificationTimeout = null;

    // Check browser support
    function checkSupport() {

        return {
            indexedDB: "indexedDB" in window,
            serviceWorker: "serviceWorker" in navigator,
            localStorage: checkLocalStorage(),
            crypto: Boolean(window.crypto && window.crypto.subtle)
        };

    }

    function checkLocalStorage() {

        try {
            const key = "__studyhub_test__";

            localStorage.setItem(key, "test");
            localStorage.removeItem(key);

            return true;

        } catch {
            return false;
        }

    }

    // Create connection notification
    function createNotification() {

        if (notification) return;

        notification = document.createElement("div");

        notification.id = "studyhubOfflineNotification";

        Object.assign(notification.style, {
            position: "fixed",
            bottom: "20px",
            right: "20px",
            zIndex: "99999",
            maxWidth: "320px",
            padding: "14px 18px",
            borderRadius: "12px",
            background: "#111c35",
            color: "#ffffff",
            fontFamily: "Arial, sans-serif",
            fontSize: "14px",
            lineHeight: "1.6",
            boxShadow: "0 8px 30px rgba(0,0,0,0.3)",
            border: "1px solid rgba(255,255,255,0.1)",
            display: "none"
        });

        document.body.appendChild(notification);

    }

    // Display notification
    function showNotification(message, type = "info") {

        if (!notification) createNotification();

        const colors = {
            success: "#4ade80",
            error: "#f87171",
            info: "#60a5fa"
        };

        notification.textContent = message;
        notification.style.borderRight =
            `4px solid ${colors[type] || colors.info}`;

        notification.style.display = "block";

        clearTimeout(notificationTimeout);

        notificationTimeout = setTimeout(() => {
            notification.style.display = "none";
        }, 4000);

    }

    // Check connection status
    function updateConnectionStatus() {

        const online = navigator.onLine;

        document.documentElement.dataset.connection =
            online ? "online" : "offline";

        const indicators = document.querySelectorAll(
            "[data-connection-indicator]"
        );

        indicators.forEach(indicator => {

            indicator.textContent = online
                ? "متصل بالشبكة"
                : "غير متصل بالإنترنت";

            indicator.dataset.status =
                online ? "online" : "offline";

        });

        showNotification(
            online
                ? "عاد اتصال الشبكة."
                : "أنت غير متصل بالشبكة. استمر في استخدام المحتوى المحفوظ محلياً.",
            online ? "success" : "info"
        );

    }

    // Register local service worker
    async function registerServiceWorker() {

        if (!("serviceWorker" in navigator)) {
            return {
                supported: false,
                registered: false
            };
        }

        try {

            const registration =
                await navigator.serviceWorker.register("./service-worker.js");

            return {
                supported: true,
                registered: true,
                registration
            };

        } catch (error) {

            console.error("Service worker registration failed:", error);

            return {
                supported: true,
                registered: false,
                error
            };

        }

    }

    // Check required browser features
    function validateEnvironment() {

        const support = checkSupport();

        const missing = Object.entries(support)
            .filter(([, available]) => !available)
            .map(([feature]) => feature);

        if (missing.length > 0) {

            console.warn(
                "Some StudyHub features are unavailable:",
                missing
            );

        }

        return {
            supported: missing.length === 0,
            missing,
            features: support
        };

    }

    // Initialize offline manager
    async function init() {

        if (!document.body) return;

        createNotification();

        window.addEventListener("online", updateConnectionStatus);
        window.addEventListener("offline", updateConnectionStatus);

        const environment = validateEnvironment();

        if (!environment.supported) {
            console.warn(
                "StudyHub browser compatibility warning:",
                environment.missing
            );
        }

        document.documentElement.dataset.connection =
            navigator.onLine ? "online" : "offline";

        const registration = await registerServiceWorker();

        if (!registration.registered) {
            console.error(
                "StudyHub could not enable offline support:",
                registration.error || "Service workers are unavailable."
            );
        }

        return {
            online: navigator.onLine,
            environment,
            serviceWorker: registration
        };

    }

    return {
        init,
        checkSupport,
        validateEnvironment,
        showNotification,
        updateConnectionStatus,
        registerServiceWorker
    };

})();

// Start offline manager
document.addEventListener("DOMContentLoaded", () => {
    StudyHubOffline.init();
});

window.StudyHubOffline = StudyHubOffline;
