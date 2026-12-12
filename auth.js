
/* ========================================
   STUDYHUB EGYPT
   LOCAL AUTHENTICATION SYSTEM
   100% OFFLINE
======================================== */

const Auth = (() => {
    const DB_NAME = "StudyHubDB";
    const DB_VERSION = 1;
    const STORE_NAME = "users";

    let database = null;

    // Open local database
    function openDatabase() {
        return new Promise((resolve, reject) => {
            if (!("indexedDB" in window)) {
                reject(new Error("المتصفح ده مش بيدعم التخزين المحلي."));
                return;
            }

            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = () => {
                const db = request.result;

                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    const store = db.createObjectStore(STORE_NAME, {
                        keyPath: "id"
                    });

                    store.createIndex("email", "email", {
                        unique: true
                    });
                }
            };

            request.onsuccess = () => {
                database = request.result;
                resolve(database);
            };

            request.onerror = () => reject(request.error);
        });
    }

    // Access user records
    async function getStore(mode = "readonly") {
        if (!database) {
            await openDatabase();
        }

        return database.transaction(STORE_NAME, mode)
            .objectStore(STORE_NAME);
    }

    // Get a user by email
    async function findUser(email) {
        const store = await getStore();
        const request = store.index("email").get(email);

        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
    }

    // Hash passwords using browser crypto
    async function hashPassword(password, salt) {
        if (!window.crypto?.subtle) {
            throw new Error(
                "تشفير كلمة المرور محتاج تفتح الموقع من localhost أو HTTPS."
            );
        }

        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey(
            "raw",
            encoder.encode(password),
            "PBKDF2",
            false,
            ["deriveBits"]
        );

        const bits = await crypto.subtle.deriveBits(
            {
                name: "PBKDF2",
                salt: encoder.encode(salt),
                iterations: 250000,
                hash: "SHA-256"
            },
            key,
            256
        );

        return Array.from(new Uint8Array(bits))
            .map(byte => byte.toString(16).padStart(2, "0"))
            .join("");
    }

    // Generate a random salt
    function generateSalt() {
        const bytes = crypto.getRandomValues(new Uint8Array(16));

        return Array.from(bytes)
            .map(byte => byte.toString(16).padStart(2, "0"))
            .join("");
    }

    function readSession() {
        const storedSession = sessionStorage.getItem("studyhub_session") ||
            localStorage.getItem("studyhub_session");

        if (!storedSession) return null;

        try {
            const session = JSON.parse(storedSession);
            return session && session.userId ? session : null;
        } catch (error) {
            console.error("StudyHub session could not be read:", error);
            sessionStorage.removeItem("studyhub_session");
            localStorage.removeItem("studyhub_session");
            return null;
        }
    }

    function saveSession(user, rememberMe = false) {
        sessionStorage.removeItem("studyhub_session");
        localStorage.removeItem("studyhub_session");

        const storage = rememberMe ? localStorage : sessionStorage;
        storage.setItem("studyhub_session", JSON.stringify({
            userId: user.id,
            loginAt: new Date().toISOString()
        }));
    }

    // Register a student
    async function register({ name, email, password }) {
        try {
            name = name?.trim();
            email = email?.trim().toLowerCase();

            if (!name || !email || !password) {
                throw new Error("كمّل البيانات المطلوبة.");
            }

            if (name.length < 2 || name.length > 50) {
                throw new Error("يجب أن يتراوح الاسم بين حرفين و50 حرفاً.");
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                throw new Error("اكتب بريد إلكتروني صحيح.");
            }

            if (password.length < 8 || password.length > 128) {
                throw new Error("كلمة المرور لازم تكون من 8 إلى 128 حرفاً.");
            }

            if (await findUser(email)) {
                throw new Error("فيه حساب مسجل بالبريد الإلكتروني ده بالفعل.");
            }

            const salt = generateSalt();
            const passwordHash = await hashPassword(password, salt);

            const user = {
                id: crypto.randomUUID(),
                name,
                email,
                salt,
                passwordHash,
                createdAt: new Date().toISOString()
            };

            const store = await getStore("readwrite");

            await new Promise((resolve, reject) => {
                const request = store.add(user);

                request.onsuccess = resolve;
                request.onerror = () => reject(request.error);
            });

            saveSession(user);

            return {
                success: true,
                message: "اتعمل حسابك بنجاح.",
                user: publicUser(user)
            };

        } catch (error) {
            console.error("StudyHub registration failed:", error);
            return {
                success: false,
                message: error.message
            };
        }
    }

    // Login
    async function login(email, password, rememberMe = false) {
        try {
            email = email?.trim().toLowerCase();

            if (!email || !password) {
                throw new Error("اكتب البريد الإلكتروني وكلمة المرور.");
            }

            const user = await findUser(email);

            if (!user) {
                throw new Error("البريد الإلكتروني أو كلمة المرور مش صح.");
            }

            const passwordHash = await hashPassword(
                password,
                user.salt
            );

            if (passwordHash !== user.passwordHash) {
                throw new Error("البريد الإلكتروني أو كلمة المرور مش صح.");
            }

            saveSession(user, rememberMe);

            return {
                success: true,
                message: "نورتنا تاني!",
                user: publicUser(user)
            };

        } catch (error) {
            console.error("StudyHub login failed:", error);
            return {
                success: false,
                message: error.message
            };
        }
    }

    // Hide private account fields
    function publicUser(user) {
        return {
            id: user.id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt
        };
    }

    // Current logged-in student
    async function getCurrentUser() {
        const session = readSession();
        if (!session) return null;

        const store = await getStore();
        const request = store.get(session.userId);

        const user = await new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });

        return user ? publicUser(user) : null;
    }

    // Update the signed-in student's profile
    async function updateProfile({ name }) {
        try {
            name = name?.trim();

            if (!name || name.length < 2 || name.length > 50) {
                throw new Error("يجب أن يتراوح الاسم بين حرفين و50 حرفاً.");
            }

            const session = readSession();
            if (!session) {
                throw new Error("سجّل دخولك الأول عشان تحدّث بياناتك.");
            }

            const store = await getStore("readwrite");
            const request = store.get(session.userId);
            const user = await new Promise((resolve, reject) => {
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error);
            });

            if (!user) {
                throw new Error("مش قادرين نلاقي الحساب ده.");
            }

            user.name = name;

            await new Promise((resolve, reject) => {
                const updateRequest = store.put(user);
                updateRequest.onsuccess = resolve;
                updateRequest.onerror = () => reject(updateRequest.error);
            });

            return {
                success: true,
                message: "اتحدّث الاسم بنجاح.",
                user: publicUser(user)
            };
        } catch (error) {
            console.error("StudyHub profile update failed:", error);
            return {
                success: false,
                message: error.message
            };
        }
    }

    // Logout
    function logout() {
        sessionStorage.removeItem("studyhub_session");
        localStorage.removeItem("studyhub_session");
        window.location.href = "index.html";
    }

    // Protect pages
    async function requireAuth() {
        const user = await getCurrentUser();

        if (!user) {
            window.location.href = "login.html";
            return null;
        }

        return user;
    }

    // Initialize
    function init() {
        return openDatabase();
    }

    return {
        init,
        register,
        login,
        logout,
        getCurrentUser,
        updateProfile,
        requireAuth
    };
})();

// Initialize database when script loads
Auth.init().catch(error => {
    console.error("StudyHub database error:", error);
});

window.Auth = Auth;
