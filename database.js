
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

    // Network failures (offline, blocked, or dropped connection)
    function isNetworkFailure(error) {
        if (!navigator.onLine) return true;
        if (!error) return false;
        if (error.name === "AuthRetryableFetchError" || error.name === "TypeError") return true;
        return /fetch|network|failed to|load failed|offline/i.test(String(error.message || ""));
    }

    // Copy rows from the cloud into the local store so they are available offline
    async function mirrorToLocal(storeName, rows) {
        try {
            const store = await getStore(storeName, "readwrite");
            await new Promise((resolve, reject) => {
                const tx = store.transaction;
                store.clear();
                rows.forEach(row => { if (row && row.id !== undefined) store.put(row); });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
        } catch (error) {
            console.warn("Could not mirror cloud data locally:", error);
        }
    }

    const CLOUD_READERS = {
        [STORES.progress]: {
            table: "student_progress", order: "updated_at",
            map: row => ({
                id: row.id, userId: row.user_id, lessonId: row.lesson_id,
                subjectId: row.subject_id, completed: row.completed,
                completedAt: row.completed_at, completedCount: row.completed_count,
                total: row.total_count, percentage: row.percentage
            })
        },
        [STORES.quizResults]: {
            table: "quiz_results", order: "completed_at",
            map: row => ({
                id: row.id, userId: row.user_id, quizId: row.quiz_id,
                subjectId: row.subject_id, title: row.title, score: Number(row.score),
                total: Number(row.total), percentage: row.percentage,
                completedAt: row.completed_at
            })
        },
        [STORES.activity]: {
            table: "study_activity", order: "occurred_at",
            map: row => ({
                id: row.id, userId: row.user_id, title: row.title,
                type: row.type, date: row.occurred_at
            })
        }
    };

    // Read a store from Supabase; on network failure fall back to the local mirror
    async function readCloudOrLocal(storeName, fetchAll) {
        const reader = CLOUD_READERS[storeName];
        try {
            const rows = await fetchAll(reader);
            await mirrorToLocal(storeName, rows);
            return rows;
        } catch (error) {
            if (!isNetworkFailure(error)) throw error;
            return null;
        }
    }

    // Get one record
    async function get(storeName, id) {
        if (storeName === STORES.progress && window.SupabaseClient) {
            const cloud = await readCloudOrLocal(storeName, async reader => {
                const { data, error } = await window.SupabaseClient
                    .from(reader.table).select("*").eq("id", id).maybeSingle();
                if (error) throw error;
                return data ? [reader.map(data)] : [];
            });
            if (cloud) return cloud[0] || null;
        }
        const store = await getStore(storeName);
        return new Promise((resolve, reject) => {
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
    }

    // Get all records
    async function getAll(storeName) {
        if (window.SupabaseClient && CLOUD_READERS[storeName]) {
            const cloud = await readCloudOrLocal(storeName, async reader => {
                const { data, error } = await window.SupabaseClient
                    .from(reader.table).select("*").order(reader.order, { ascending: false });
                if (error) throw error;
                return (data || []).map(reader.map);
            });
            if (cloud) return cloud;
        }
        const store = await getStore(storeName);
        return new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
        });
    }

    // Delete one record
    async function remove(storeName, id) {
        const cloudTables = {
            [STORES.progress]: "student_progress",
            [STORES.quizResults]: "quiz_results",
            [STORES.activity]: "study_activity"
        };
        if (window.SupabaseClient && cloudTables[storeName]) {
            const { error } = await window.SupabaseClient.from(cloudTables[storeName]).delete().eq("id", id);
            if (error) throw error;
            return true;
        }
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
        quizId, subjectId, title, score, total, userId
    }) {
        if (typeof score !== "number" || typeof total !== "number" ||
            total <= 0 || score < 0 || score > total) {
            throw new Error("نتيجة الاختبار مش صحيحة.");
        }
        const { data: authData, error: authError } = await window.SupabaseClient.auth.getUser();
        if (authError) throw authError;
        if (!authData.user || authData.user.id !== userId) throw new Error("سجّل دخولك لحفظ النتيجة.");
        const row = {
            user_id: authData.user.id, quiz_id: quizId || null,
            subject_id: subjectId || null, title: title || "",
            score, total, percentage: Math.round((score / total) * 100)
        };
        const { data, error } = await window.SupabaseClient.from("quiz_results").insert(row).select("*").single();
        if (error) throw error;
        return {
            id: data.id, quizId: data.quiz_id, subjectId: data.subject_id,
            title: data.title, score: Number(data.score), total: Number(data.total),
            percentage: data.percentage, userId: data.user_id,
            completedAt: data.completed_at
        };
    }

    // Save student progress
    async function saveProgress(subjectId, completed, total, userId = null) {
        if (!subjectId || !Number.isInteger(completed) || !Number.isInteger(total) ||
            completed < 0 || total < completed) {
            throw new Error("بيانات التقدم الدراسي مش صحيحة.");
        }
        const { data: authData, error: authError } = await window.SupabaseClient.auth.getUser();
        if (authError) throw authError;
        if (!authData.user || authData.user.id !== userId) throw new Error("سجّل دخولك لحفظ تقدمك.");
        const id = "subject-" + userId + "-" + subjectId;
        const row = {
            id, user_id: userId, subject_id: subjectId,
            completed: completed >= total && total > 0,
            completed_count: completed, total_count: total,
            percentage: total > 0 ? Math.round((completed / total) * 100) : 0
        };
        const { data, error } = await window.SupabaseClient.from("student_progress")
            .upsert(row, { onConflict: "id" }).select("*").single();
        if (error) throw error;

        // Count meaningful study progress for the hourly public section ranking.
        if (completed > 0) {
            const sectionTitles = {
                english: "اللغة الإنجليزية",
                arabic: "اللغة العربية",
                programming: "البرمجة والذكاء الاصطناعي",
                history: "التاريخ"
            };
            const sectionTitle = sectionTitles[String(subjectId)] || String(subjectId).replace(/[-_]+/g, " ");
            try {
                const { error: usageError } = await window.SupabaseClient
                    .from("study_section_usage")
                    .insert({
                        user_id: userId,
                        section_key: String(subjectId).slice(0, 100),
                        section_title: sectionTitle.slice(0, 160)
                    });
                if (usageError) console.warn("Section usage tracking failed:", usageError.message);
            } catch (usageError) {
                console.warn("Section usage tracking failed:", usageError?.message || usageError);
            }
        }

        return {
            id: data.id, userId: data.user_id, subjectId: data.subject_id,
            completed: data.completed, completedCount: data.completed_count,
            total: data.total_count, percentage: data.percentage
        };
    }

    // Record activity
    async function addActivity(title, type = "study", userId = null) {
        if (!title?.trim()) throw new Error("Activity title is required.");
        const { data: authData, error: authError } = await window.SupabaseClient.auth.getUser();
        if (authError) throw authError;
        if (!authData.user || authData.user.id !== userId) throw new Error("سجّل دخولك لحفظ النشاط.");
        const { data, error } = await window.SupabaseClient.from("study_activity")
            .insert({ user_id: userId, title: title.trim(), type })
            .select("*").single();
        if (error) throw error;
        if (type === "lesson") void window.AdminActivity?.record("lesson_completed");
        return { id: data.id, userId: data.user_id, title: data.title, type: data.type, date: data.occurred_at };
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
        const [subjects, lessons, materials, quizResults, progress, activity] = await Promise.all([
            getAll(STORES.subjects), getAll(STORES.lessons), getAll(STORES.materials),
            getAll(STORES.quizResults), getAll(STORES.progress), getAll(STORES.activity)
        ]);
        const studentProgress = progress.filter(item => item.userId === userId);
        const studentResults = quizResults.filter(item => item.userId === userId);
        const studentActivity = activity.filter(item => item.userId === userId);
        return {
            subjects: subjects.length, lessons: lessons.length, materials: materials.length,
            quizzes: studentResults.length,
            completedLessons: studentProgress.filter(item => item.completed && item.lessonId).length,
            activity: studentActivity.length, quizResults: studentResults,
            progress: studentProgress
        };
    }

    // Complete a lesson
    async function completeLesson(lessonId, userId) {
        const lesson = await get(STORES.lessons, lessonId);
        if (!lesson) throw new Error("Lesson not found.");
        if (!userId) throw new Error("لازم تسجّل دخولك عشان نحفظ تقدمك.");
        const { data: authData, error: authError } = await window.SupabaseClient.auth.getUser();
        if (authError) throw authError;
        if (!authData.user || authData.user.id !== userId) throw new Error("سجّل دخولك لحفظ تقدمك.");
        const progressId = "lesson-" + userId + "-" + lessonId;
        const existing = await get(STORES.progress, progressId);
        const { data, error } = await window.SupabaseClient.from("student_progress")
            .upsert({
                id: progressId, user_id: userId, lesson_id: lessonId,
                subject_id: lesson.subjectId, completed: true,
                completed_at: new Date().toISOString()
            }, { onConflict: "id" }).select("*").single();
        if (error) throw error;
        if (!existing) {
            await addActivity("خلصت درس: " + lesson.title, "lesson", userId);
            const sectionTitles = {
                english: "اللغة الإنجليزية",
                arabic: "اللغة العربية",
                programming: "البرمجة والذكاء الاصطناعي",
                history: "التاريخ"
            };
            const sectionTitle = sectionTitles[String(lesson.subjectId)] || String(lesson.subjectId || "قسم دراسي").replace(/[-_]+/g, " ");
            try {
                const { error: usageError } = await window.SupabaseClient
                    .from("study_section_usage")
                    .insert({
                        user_id: userId,
                        section_key: String(lesson.subjectId || "general").slice(0, 100),
                        section_title: sectionTitle.slice(0, 160)
                    });
                if (usageError) console.warn("Section usage tracking failed:", usageError.message);
            } catch (usageError) {
                console.warn("Section usage tracking failed:", usageError?.message || usageError);
            }
        }
        return {
            id: data.id, userId: data.user_id, lessonId: data.lesson_id,
            subjectId: data.subject_id, completed: data.completed,
            completedAt: data.completed_at
        };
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
