const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const ROOT = path.resolve(__dirname);
const PORT = Number(process.argv[2] || 5500);
const MIME_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml"
};

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    console.error("Choose a valid port number between 1 and 65535.");
    process.exit(1);
}

const server = http.createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" });
        response.end();
        return;
    }

    let filePath;
    try {
        const pathname = decodeURIComponent(
            new URL(request.url, "http://127.0.0.1").pathname
        );
        const normalizedPath = pathname.replace(/\\/+$/, "") || "/";
        const routePages = new Map([
            ["/login", "login.html"], ["/register", "register.html"],
            ["/dashboard", "dashboard.html"], ["/subjects", "subjects.html"],
            ["/materials", "subjects.html"], ["/quizzes", "quizzes.html"],
            ["/profile", "profile.html"], ["/welcome", "welcome.html"],
            ["/privacy", "privacy.html"], ["/terms", "terms.html"], ["/contact", "contact.html"],
            ["/test", "test.html"],
            ["/features", "index.html"], ["/about", "index.html"]
        ]);
        const relativePath = normalizedPath === "/"
            ? "index.html"
            : routePages.get(normalizedPath) ||
                normalizedPath.replace(/^\\/+/, "").replace(/\\//g, path.sep);
        filePath = path.resolve(ROOT, relativePath);
    } catch (error) {
        console.error("Invalid local request path:", error);
        response.writeHead(400);
        response.end("Invalid request path.");
        return;
    }

    const rootPrefix = `${ROOT}${path.sep}`.toLowerCase();
    if (!filePath.toLowerCase().startsWith(rootPrefix)) {
        response.writeHead(403);
        response.end("Forbidden.");
        return;
    }

    try {
        const content = await fs.readFile(filePath);
        const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] ||
            "application/octet-stream";

        response.writeHead(200, {
            "Cache-Control": "no-cache",
            "Content-Type": contentType,
            "X-Content-Type-Options": "nosniff"
        });
        response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
        if (error.code === "ENOENT" || error.code === "EISDIR") {
            response.writeHead(404);
            response.end("Not found.");
            return;
        }

        console.error("Could not read a local project file:", error);
        response.writeHead(500);
        response.end("Could not read the requested file.");
    }
});

server.on("error", error => {
    console.error(`Could not start the local server on port ${PORT}:`, error.message);
    process.exitCode = 1;
});

server.listen(PORT, "127.0.0.1", () => {
    console.log(`StudyHub is running at http://127.0.0.1:${PORT}`);
    console.log("Keep this window open while you use the site.");
});
