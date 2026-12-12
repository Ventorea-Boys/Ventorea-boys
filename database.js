
/* ========================================
   STUDYHUB EGYPT
   LOCAL DATABASE ENGINE
   INDEXEDDB - 100% OFFLINE
======================================== */

const StudyHubDB = (() => {

    const DB_NAME = "StudyHubDataDB";
    const DB_VERSION = 2;

    let db = null;

    const STORES = {
        subjects: "subjects",
        lessons: "lessons",
        materials: "materials",
        quizzes: "quizzes",
        quizResults: "quizResults",
        progress: "progress",
        activity: "activity",
        settings: "settings"
    };

    // Open database
    function init() {
        return new Promise((resolve, reject) => {

            if (db) {
                resolve(db);
                return;
            }

            if (!("indexedDB" in window)) {
                reject(new Error("IndexedDB is not supported."));
                return;
            }

            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = event => {

                const database = event.target.result;

                Object.values(STORES).forEach(storeName => {

                    if (!database.objectStoreNames.contains(storeName)) {

                        database.createObjectStore(storeName, {
                            keyPath: "id"
                        });

                    }

                });

            };

            request.onsuccess = () => {
                db = request.result;

                db.onversionchange = () => {
                    db.close();
                    db = null;
                };

                resolve(db);
            };

            request.onerror = () => {
                reject(request.error);
            };

        });
    }

    // Get a database store
    async function getStore(storeName, mode = "readonly") {

        await init();

        if (!Object.values(STORES).includes(storeName)) {
            throw new Error("Unknown database store.");
        }

        return db.transaction(storeName, mode)
            .objectStore(storeName);
    }

    // Add a record
    async function add(storeName, data) {

        const store = await getStore(storeName, "readwrite");

        const record = {
            ...data,
            id: data.id || crypto.randomUUID(),
            updatedAt: new Date().toISOString()
        };

        return new Promise((resolve, reject) => {

            const request = store.add(record);

            request.onsuccess = () => resolve(record);
            request.onerror = () => reject(request.error);

        });
    }

    // Update or insert a record
    async function save(storeName, data) {

        const store = await getStore(storeName, "readwrite");

        const record = {
            ...data,
            id: data.id || crypto.randomUUID(),
            updatedAt: new Date().toISOString()
        };

        return new Promise((resolve, reject) => {

            const request = store.put(record);

            request.onsuccess = () => resolve(record);
            request.onerror = () => reject(request.error);

        });
    }

    // Get one record
    async function get(storeName, id) {

        const store = await getStore(storeName);

        return new Promise((resolve, reject) => {

            const request = store.get(id);

            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);

        });
    }

    // Get all records
    async function getAll(storeName) {

        const store = await getStore(storeName);

        return new Promise((resolve, reject) => {

            const request = store.getAll();

            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);

        });
    }

    // Delete one record
    async function remove(storeName, id) {

        const store = await getStore(storeName, "readwrite");

        return new Promise((resolve, reject) => {

            const request = store.delete(id);

            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);

        });
    }

    // Clear a store
    async function clear(storeName) {

        const store = await getStore(storeName, "readwrite");

        return new Promise((resolve, reject) => {

            const request = store.clear();

            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);

        });
    }

    // Find records using a filter
    async function find(storeName, callback) {

        if (typeof callback !== "function") {
            throw new Error("A filter function is required.");
        }

        const records = await getAll(storeName);

        return records.filter(callback);
    }

    // Save a subject
    async function addSubject(name, description = "", metadata = {}) {

        if (!name?.trim()) {
            throw new Error("Subject name is required.");
        }

        return add(STORES.subjects, {
            ...metadata,
            name: name.trim(),
            description
        });
    }

    // Save a lesson
    async function addLesson(subjectId, title, content = "") {

        if (!subjectId || !title?.trim()) {
            throw new Error("Subject and lesson title are required.");
        }

        return add(STORES.lessons, {
            subjectId,
            title: title.trim(),
            content,
            completed: false
        });
    }

    // Save educational material
    async function addMaterial(subjectId, title, content, type = "notes") {

        if (!subjectId || !title?.trim()) {
            throw new Error("Subject and material title are required.");
        }

        return add(STORES.materials, {
            subjectId,
            title: title.trim(),
            content: content || "",
            type
        });
    }

    // Save quiz results
    async function saveQuizResult({
        quizId,
        subjectId,
        title,
        score,
        total,
        userId
    }) {

        if (
            typeof score !== "number" ||
            typeof total !== "number" ||
            total <= 0 ||
            score < 0 ||
            score > total
        ) {
            throw new Error("نتيجة الاختبار مش صحيحة.");
        }

        return add(STORES.quizResults, {
            quizId,
            subjectId,
            title,
            userId,
            score,
            total,
            percentage: Math.round((score / total) * 100),
            completedAt: new Date().toISOString()
        });
    }

    // Save student progress
    async function saveProgress(subjectId, completed, total, userId = null) {

        if (
            !subjectId ||
            !Number.isInteger(completed) ||
            !Number.isInteger(total) ||
            completed < 0 ||
            total < completed
        ) {
            throw new Error("بيانات التقدم الدراسي مش صحيحة.");
        }

        const existing = await find(
            STORES.progress,
            item => item.subjectId === subjectId && item.userId === userId
        );

        const record = {
            subjectId,
            userId,
            completed,
            total,
            percentage: total > 0
                ? Math.round((completed / total) * 100)
                : 0
        };

        if (existing.length) {
            record.id = existing[0].id;
        }

        return save(STORES.progress, record);
    }

    // Record activity
    async function addActivity(title, type = "study", userId = null) {

        if (!title?.trim()) {
            throw new Error("Activity title is required.");
        }

        return add(STORES.activity, {
            title: title.trim(),
            type,
            userId,
            date: new Date().toISOString()
        });
    }

    // Save application settings
    async function setSetting(key, value) {

        if (!key) {
            throw new Error("Setting key is required.");
        }

        return save(STORES.settings, {
            id: key,
            value
        });
    }

    // Read application settings
    async function getSetting(key) {

        const setting = await get(STORES.settings, key);

        return setting ? setting.value : null;
    }

    // Get database information
    async function getStatistics(userId = null) {

        const [
            subjects,
            lessons,
            materials,
            quizResults,
            progress,
            activity
        ] = await Promise.all([
            getAll(STORES.subjects),
            getAll(STORES.lessons),
            getAll(STORES.materials),
            getAll(STORES.quizResults),
            getAll(STORES.progress),
            getAll(STORES.activity)
        ]);

        const studentProgress = progress.filter(
            item => item.userId === userId
        );
        const studentResults = quizResults.filter(
            item => item.userId === userId
        );
        const studentActivity = activity.filter(
            item => item.userId === userId
        );

        return {
            subjects: subjects.length,
            lessons: lessons.length,
            materials: materials.length,
            quizzes: studentResults.length,
            completedLessons: studentProgress.filter(
                item => item.completed === true && item.lessonId
            ).length,
            activity: studentActivity.length,
            quizResults: studentResults,
            progress: studentProgress
        };
    }

    // Complete a lesson
    async function completeLesson(lessonId, userId) {

        const lesson = await get(STORES.lessons, lessonId);

        if (!lesson) {
            throw new Error("Lesson not found.");
        }

        if (!userId) {
            throw new Error("لازم تسجّل دخولك عشان نحفظ تقدمك.");
        }

        const progressId = `lesson-${userId}-${lessonId}`;
        const existingProgress = await get(STORES.progress, progressId);
        const updated = await save(STORES.progress, {
            id: progressId,
            lessonId,
            subjectId: lesson.subjectId,
            userId,
            completed: true,
            completedAt: new Date().toISOString()
        });

        if (!existingProgress) {
            await addActivity(
                `خلصت درس: ${lesson.title}`,
                "lesson",
                userId
            );
        }

        return updated;
    }

    // Initialize database
    async function initialize() {

        await init();

        console.log("StudyHub local database ready.");

        return true;
    }

    return {
        init,
        initialize,

        add,
        save,
        get,
        getAll,
        remove,
        clear,
        find,

        addSubject,
        addLesson,
        addMaterial,

        saveQuizResult,
        saveProgress,
        completeLesson,

        addActivity,

        setSetting,
        getSetting,

        getStatistics,

        STORES
    };

})();

// Initialize automatically
StudyHubDB.initialize().catch(error => {
    console.error("StudyHub database initialization failed:", error);
});

// Global access
window.StudyHubDB = StudyHubDB;
