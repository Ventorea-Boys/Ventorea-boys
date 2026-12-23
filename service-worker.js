
/* ========================================
   STUDYHUB EGYPT
   SERVICE WORKER
   OFFLINE CACHE SYSTEM
======================================== */

const CACHE_VERSION = "studyhub-v32";

const CLEAN_ROUTE_PAGES = new Map([
    ["login", "login.html"], ["register", "register.html"],
    ["dashboard", "dashboard.html"], ["subjects", "subjects.html"],
    ["materials", "subjects.html"], ["quizzes", "quizzes.html"], ["ranking", "ranking.html"],
    ["profile", "profile.html"], ["welcome", "welcome.html"],
    ["privacy", "privacy.html"], ["terms", "terms.html"],
    ["features", "index.html"], ["about", "index.html"]
]);

function getRoutePageUrl(url) {
    const pathname = url.pathname.replace(/\/+$/, "");
    const route = pathname.split("/").pop();
    const page = CLEAN_ROUTE_PAGES.get(route);
    if (!page) return null;

    const pageUrl = new URL(url);
    pageUrl.pathname = pathname.slice(0, -route.length) + page;
    if (page === "index.html" && (route === "features" || route === "about")) {
        pageUrl.searchParams.set("clean-route", route);
    }
    return pageUrl;
}

const APP_FILES = [
    "./",
    "./index.html",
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
    "./support.js",
    "./pdf-ai-worker.js",
    "./support.css?v=smart-support-20261215",
    "./support.js?v=session-refresh-20261215",
    "./manifest.json",
    "./Efham%20Education%20Logo%20with%20Book%20and%20Cap.png",
    "./login.html",
    "./register.html",
    "./subjects.html",
    "./subjects.js",
    "./quizzes.html",
    "./ranking.html",
    "./ranking.js",
    "./profile.html",
    "./privacy.html",
    "./terms.html",
    "./profile.js"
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

    // Cache the pinned browser-side AI and PDF.js runtime after first download.
    if (url.origin !== self.location.origin) {
        if (url.origin !== "https://cdn.jsdelivr.net") return;
        const allowedRuntime =
            url.pathname.includes("/npm/@huggingface/transformers@3.7.2/") ||
            url.pathname.includes("/npm/pdfjs-dist@4.10.38/");
        if (!allowedRuntime) return;
        event.respondWith(
            caches.open(CACHE_VERSION).then(async cache => {
                const cached = await cache.match(request);
                if (cached) return cached;
                const response = await fetch(request);
                if (response && response.ok && response.type !== "opaque") {
                    try { await cache.put(request, response.clone()); } catch (_) {}
                }
                return response;
            })
        );
        return;
    }

    // Never cache external websites
    if (url.origin !== self.location.origin) return;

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
