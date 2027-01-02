/* ========================================
   STUDYHUB EGYPT
   SERVICE WORKER
   OFFLINE CACHE SYSTEM
======================================== */

const CACHE_VERSION="studyhub-wallet-unlimited-balance-20270102";

const CLEAN_ROUTE_PAGES = new Map([
    ["ai-study", "ai-study.html"],
    ["login", "login.html"], ["register", "register.html"],
    ["dashboard", "dashboard.html"], ["subjects", "subjects.html"], ["wallet", "wallet.html"],
    ["materials", "materials.html"], ["quizzes", "quizzes.html"], ["ranking", "ranking.html"],
    ["profile", "profile.html"], ["admin", "admin.html"], ["admin.en", "admin.en.html"], ["welcome", "welcome.html"],
    ["privacy", "privacy.html"], ["terms", "terms.html"], ["contact", "contact.html"],
    ["features", "index.html"], ["about", "index.html"], ["aboutus", "aboutus.html"]
]);

function getRoutePageUrl(url) {
    const pathname = url.pathname.replace(/\/+$/, "");
    const route = pathname.split("/").pop();
    const page = CLEAN_ROUTE_PAGES.get(route);
    if (!page) return null;

    const pageUrl = new URL(url);
    pageUrl.pathname = pathname.slice(0, -route.length) + page;
    if (page === "index.html" && (route === "features" || route === "about" || route === "aboutus")) {
        pageUrl.searchParams.set("clean-route", route);
    }
    return pageUrl;
}

const APP_FILES = [
    "./",
    "./index.html",
    "./aboutus.html",
    "./contact.html",
    "./index.css",
    "./index.js",
    "./i18n.js",
    "./welcome.html",
    "./404.html",
    "./auth.css",
    "./auth.js",
    "./dashboard.css",
    "./dashboard.html",
    "./dashboard.js",
    "./database.js",
    "./education.js",
    "./offline.html",
    "./offline.js",
    "./support.css",
    "./support.css?v=neo-position-20270102",
    "./support.js",
    "./support.js?v=public-guest-chat-20261225",
    "./study-nvidia.mjs",
    "./study-nvidia.mjs?v=summary-pipeline-20261227-parallel",
    "./study-nvidia.mjs?v=files-photos-only-20261227",
    "./study-nvidia.mjs?v=wallet-credits-20270101",
    "./study-response.mjs",
    "./study-response.mjs?v=visual-study-aids-20261224",
    "./summary-report.mjs?v=visual-study-aids-20261224",
    "./study-response.css",
    "./study-response.css?v=visual-study-aids-20261224",
    "./ai-study.html",
    "./ai-study.js",
    "./ai-study.js?v=500mb-upload-20261224",
    "./support.css?v=smart-support-20261215",
    "./support.js?v=session-refresh-20261215",
    "./manifest.json",
    "./Efham%20Education%20Logo%20with%20Book%20and%20Cap.png",
    "./login.html",
    "./register.html",
    "./subjects.html",
    "./subjects.js",
    "./subjects.js?v=study-session-refresh-20261227",
    "./subjects.js?v=lesson-input-photos-20261227",
    "./subjects.js?v=files-photos-only-20261227",
    "./subjects.js?v=free-storage-limit-20261224",
    "./subjects.js?v=wallet-credits-20270101",
    "./wallet.html?v=wallet-green-numbers-20270102",
    "./wallet.html?v=unlimited-balance-20270102",
    "./wallet.js",
    "./wallet-client.js",
    "./wallet.js?v=trial-weekly-20270102",
    "./wallet.js?v=unlimited-balance-20270102",
    "./wallet.js?v=wallet-credits-20270101",
    "./wallet-client.js?v=wallet-credits-20270101",
    "./auth.js?v=wallet-credits-20270101",
    "./quizzes.html",
    "./ranking.html",
    "./ranking.js",
    "./ranking.js?v=hourly-ranking-20261225",
    "./profile.html",
    "./privacy.html",
    "./terms.html",
    "./profile.js",
    "./profile.js?v=unverified-contact-phone-20261224",
    "./auth.js?v=unverified-contact-phone-20261224",
    "./admin.html",
    "./admin.css?v=admin-activity-20261224",
    "./admin.js?v=admin-activity-20261224",
    "./admin.en.html",
    "./admin-en.js?v=admin-english-20261224",
    "./theme.css",
    "./theme.css?v=dashboard-shared-green-20270102",
    "./theme.js",
    "./theme.js?v=appearance-global-20261215",
    "./theme.js?v=appearance-20261215",
    "./auth.js?v=session-ready-20261214",
    "./auth.js?v=ranking-20261214",
    "./auth.js?v=admin-users-20261224",
    "./auth.js?v=admin-access-20261225",
    "./auth.js?v=password-reset-20261219",
    "./auth.css?v=password-reset-20261219",
    "./admin.css?v=admin-users-20261224",
    "./admin.js?v=admin-users-20261224",
    "./i18n.js?v=msa-arabic-20261214",
    "./i18n.js?v=arabic-only-20261214",
    "./i18n.js?v=ranking-grade-20261215",
    "./i18n.js?v=pdf-learning-1",
    "./support.css?v=smart-support-20261218",
    "./profile.js?v=email-phone-contact-20261225",
    "./auth.css?v=google-oauth-20261214",
    "./auth.css?v=email-register-20261214",
    "./auth.js?v=auth-confirmation-20261215",
    "./dashboard.js?v=diagnostic-20261215",
    "./admin-en.js?v=admin-users-20261224",
    "./admin.css?v=admin-moderation-20261225",
    "./admin.js?v=nvidia-model-test-20261227",
    "./admin.js?v=nvidia-diagnostics-fix-20261227",
    "./admin-en.js?v=admin-moderation-20261225",
    "./dashboard.js?v=account-warnings-20261225",
    "./dashboard.js?v=prep-subject-defaults-20270102",
    "./materials.html",
    "./reset-password.html",
    "./service-worker.js",
    "./vendor/katex/katex.min.css?v=offline-vendor-1",
    "./vendor/katex/katex.mjs?v=offline-vendor-1",
    "./vendor/pdfjs/pdf.mjs?v=offline-vendor-1",
    "./vendor/pdfjs/pdf.worker.mjs?v=offline-vendor-1",
    "./vendor/supabase/supabase.umd.js?v=offline-vendor-1",
    "./vendor/tus/tus.min.js?v=offline-vendor-1",
    "./study-nvidia.mjs?v=cloudflare-web-search-20261227",
    "./study-response.mjs?v=20261224-mathfix",
    "./study-response.mjs?v=quiz-aids-details-20261224",
    "./vendor/katex/katex.min.css",
    "./vendor/katex/katex.mjs",
    "./vendor/pdfjs/pdf.mjs",
    "./vendor/pdfjs/pdf.worker.mjs",
    "./vendor/supabase/supabase.umd.js",
    "./vendor/tus/tus.min.js",
    "./vendor/katex/fonts/KaTeX_AMS-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2",
    "./vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2",
    "./vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Main-Bold.woff2",
    "./vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2",
    "./vendor/katex/fonts/KaTeX_Main-Italic.woff2",
    "./vendor/katex/fonts/KaTeX_Main-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2",
    "./vendor/katex/fonts/KaTeX_Math-Italic.woff2",
    "./vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2",
    "./vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2",
    "./vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Script-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Size1-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Size2-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Size3-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Size4-Regular.woff2",
    "./vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2"
];

// Install and cache local files
self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_VERSION)
            .then(cache => cache.addAll(APP_FILES))
            .then(() => self.skipWaiting())

    );

});

// Remove old caches
self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys()
            .then(cacheNames => {

                return Promise.all(

                    cacheNames
                        .filter(name => name.startsWith("studyhub-") && name !== CACHE_VERSION)
                        .map(name => caches.delete(name))

                );

            })
            .then(() => self.clients.claim())

    );

});

// Handle requests
self.addEventListener("fetch", event => {

    const request = event.request;

    // Only handle GET requests
    if (request.method !== "GET") return;

    const url = new URL(request.url);

    // Every runtime dependency is vendored under ./vendor, so only same-origin
    // static assets are handled here. API responses can contain authenticated user
    // data and must never enter the shared service-worker cache.
    if (url.origin !== self.location.origin) return;
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return;

    // Navigation requests
    if (request.mode === "navigate") {

        event.respondWith(

            fetch(request)
                .then(async response => {

                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_VERSION).then(cache => {
                            cache.put(request, copy);
                        });
                        return response;
                    }

                    const routePageUrl = getRoutePageUrl(url);
                    if (routePageUrl) {
                        const cachedRoutePage = await caches.match(routePageUrl.href, {
                            ignoreSearch: true
                        });
                        if (cachedRoutePage) return cachedRoutePage;

                        const routePage = await fetch(routePageUrl.href);
                        if (routePage && routePage.ok) return routePage;
                    }

                    return response;

                })
                .catch(async () => {

                    const cachedPage = await caches.match(request, {
                        ignoreSearch: true
                    });

                    if (cachedPage) return cachedPage;

                    const routePageUrl = getRoutePageUrl(url);
                    if (routePageUrl) {
                        const cachedRoutePage = await caches.match(routePageUrl.href, {
                            ignoreSearch: true
                        });
                        if (cachedRoutePage) return cachedRoutePage;
                    }

                    const fallback = await caches.match("./offline.html");

                    return fallback || Response.error();

                })

        );

        return;

    }

    // Local CSS, JavaScript, images and other assets
    event.respondWith(

        caches.match(request)
            .then(cachedResponse => {

                if (cachedResponse) return cachedResponse;

                return fetch(request).then(response => {

                    if (!response || !response.ok) {
                        return response;
                    }

                    const copy = response.clone();

                    caches.open(CACHE_VERSION).then(cache => {
                        cache.put(request, copy);
                    });

                    return response;

                });

            })

    );

});

// Allow the application to request an update
self.addEventListener("message", event => {

    if (event.data === "SKIP_WAITING") {
        self.skipWaiting();
    }

});
