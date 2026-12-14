
/* ========================================
   STUDYHUB EGYPT
   PROFILE CONTROLLER
   100% OFFLINE
======================================== */

const StudyHubProfile = (() => {

    let currentUser = null;

    const $ = id => document.getElementById(id);

    // Display messages
    function showMessage(text, type = "info") {

        const message = $("profileMessage");

        if (!message) return;

        message.textContent = text;
        message.classList.remove("success", "error");

        if (type === "success") {
            message.classList.add("success");
        }

        if (type === "error") {
            message.classList.add("error");
        }

    }

    // Load account information
    function renderProfile(user) {

        if (!user) return;

        const name = user.name || "الطالب";
        const email = user.email || "";
        const initial = name.trim().charAt(0) || "ط";

        if ($("displayName")) {
            $("displayName").value = name;
        }

        if ($("profileDisplayName")) {
            $("profileDisplayName").textContent = name;
        }

        if ($("profileEmail")) {
            $("profileEmail").textContent = email;
        }

        if ($("accountEmail")) {
            $("accountEmail").value = email;
        }

        const avatarUrl = user.avatarUrl || "";

        ["profileAvatar", "topAvatar", "userAvatar"].forEach(id => {
            const element = $(id);
            if (!element) return;
            if (avatarUrl) {
                element.textContent = "";
                let image = element.querySelector("img");
                if (!image) {
                    image = document.createElement("img");
                    image.alt = "الصورة الشخصية";
                    element.appendChild(image);
                }
                image.src = avatarUrl;
            } else {
                element.querySelector("img")?.remove();
                element.textContent = initial;
            }
        });

        if ($("accountCreated")) {

            $("accountCreated").value = user.createdAt
                ? new Date(user.createdAt).toLocaleDateString("ar-EG")
                : "غير متاح";

        }

    }

    // Load learning statistics
    async function loadStatistics() {

        if (!window.StudyHubDB || !window.StudyHubEducation) {
            throw new Error("قاعدة البيانات غير متاحة.");
        }

        await StudyHubDB.init();
        await StudyHubEducation.init();

        const statistics = await StudyHubDB.getStatistics(currentUser.id);
        const progressPercentage = statistics.lessons > 0
            ? Math.round(
                (statistics.completedLessons / statistics.lessons) * 100
            )
            : 0;

        if ($("subjectsStat")) {
            $("subjectsStat").textContent = statistics.subjects;
        }

        if ($("lessonsStat")) {
            $("lessonsStat").textContent = statistics.completedLessons;
        }

        if ($("quizzesStat")) {
            $("quizzesStat").textContent = statistics.quizzes;
        }

        if ($("progressStat")) {
            $("progressStat").textContent =
                Math.min(progressPercentage, 100) + "%";
        }

    }

    // Save profile
    async function saveProfile(event) {

        event.preventDefault();

        const nameInput = $("displayName");

        if (!nameInput) return;

        const newName = nameInput.value.trim();

        if (newName.length < 2 || newName.length > 50) {
            showMessage("الاسم لازم يكون من حرفين لـ 50 حرف.", "error");
            return;
        }

        if (!window.Auth || typeof Auth.updateProfile !== "function") {
            showMessage(
                "تحديث الاسم مش متاح دلوقتي.",
                "error"
            );
            return;
        }

        try {

            const result = await Auth.updateProfile({
                name: newName
            });

            if (!result || result.success === false) {
                throw new Error(
                    result?.message || "تعذر تحديث الاسم."
                );
            }

            currentUser = await Auth.getCurrentUser();

            renderProfile(currentUser);

            showMessage("اتحدّث الاسم بنجاح.", "success");

        } catch (error) {

            console.error("تعذر تحديث الملف الشخصي:", error);

            showMessage(
                error.message || "حدث خطأ أثناء تحديث الحساب.",
                "error"
            );

        }

    }

    // Upload and save the student's profile photo
    async function uploadAvatar(event) {
        const input = event.target;
        const file = input.files?.[0];
        if (!file) return;

        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!allowedTypes.includes(file.type)) {
            showMessage("اختر صورة بصيغة JPG أو PNG أو WebP.", "error");
            input.value = "";
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            showMessage("يجب ألا يتجاوز حجم الصورة 2 ميجابايت.", "error");
            input.value = "";
            return;
        }
        if (!window.SupabaseClient || !currentUser?.id || !window.Auth?.updateAvatar) {
            showMessage("خدمة الصور غير متاحة حاليًا. حدّث الصفحة وحاول مرة أخرى.", "error");
            input.value = "";
            return;
        }

        const button = document.querySelector(".avatar-upload-button");
        const originalText = button?.textContent || "تغيير الصورة الشخصية";
        if (button) {
            button.textContent = "جارٍ رفع الصورة...";
            button.style.pointerEvents = "none";
            button.style.opacity = "0.65";
        }

        try {
            const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
            const filePath = currentUser.id + "/" + Date.now() + "." + extension;
            const { error: uploadError } = await SupabaseClient.storage
                .from("avatars")
                .upload(filePath, file, {
                    cacheControl: "3600",
                    contentType: file.type,
                    upsert: false
                });
            if (uploadError) throw uploadError;

            const { data } = SupabaseClient.storage.from("avatars").getPublicUrl(filePath);
            const result = await Auth.updateAvatar(data.publicUrl);
            if (!result?.success) throw new Error(result?.message || "تعذر حفظ الصورة الشخصية.");

            currentUser.avatarUrl = data.publicUrl;
            renderProfile(currentUser);
            showMessage("تم تحديث صورتك الشخصية بنجاح.", "success");
        } catch (error) {
            console.error("Avatar upload failed:", error);
            showMessage(error.message || "حدث خطأ أثناء رفع الصورة.", "error");
        } finally {
            input.value = "";
            if (button) {
                button.textContent = originalText;
                button.style.pointerEvents = "";
                button.style.opacity = "";
            }
        }
    }

    // Mobile navigation
    function setupMobileNavigation() {

        const menuButton = $("menuButton");
        const sidebar = $("sidebar");

        if (!menuButton || !sidebar) return;

        menuButton.addEventListener("click", () => {
            const isOpen = sidebar.classList.toggle("open");
            menuButton.setAttribute("aria-expanded", String(isOpen));
        });

    }

    // Logout
    function setupLogout() {

        const logoutButtons = [
            $("logoutButton"),
            $("logoutProfileButton")
        ];

        logoutButtons.forEach(button => {

            if (!button) return;

            button.addEventListener("click", () => {

                if (window.Auth) {
                    Auth.logout();
                }

            });

        });

    }

    // Presence indicator: green online, red offline, yellow away, white hidden.
    function updateConnection() {
        const indicator = $("connectionIcon");
        if (!indicator) return;

        let hidden = false;
        try { hidden = localStorage.getItem("efham-presence-hidden") === "true"; } catch (error) {}
        const state = hidden ? "hidden" : !navigator.onLine ? "offline" :
            document.hidden ? "away" : "online";
        const colors = { online: "#22c55e", offline: "#ef4444", away: "#facc15", hidden: "#ffffff" };
        const labels = { online: "متصل", offline: "غير متصل", away: "بالخارج", hidden: "الحالة مخفية" };

        indicator.className = "connection-status status-" + state;
        indicator.textContent = "";
        indicator.style.setProperty("--presence-color", colors[state]);
        indicator.title = labels[state] + "، اضغط لتغيير إظهار الحالة";
        indicator.setAttribute("aria-label", labels[state]);
        indicator.setAttribute("role", "button");
        indicator.tabIndex = 0;
    }

    function setupConnectionStatus() {

        window.addEventListener("online", updateConnection);
        window.addEventListener("offline", updateConnection);
        document.addEventListener("visibilitychange", updateConnection);

        const indicator = $("connectionIcon");
        if (indicator) {
            const toggleHidden = () => {
                let hidden = false;
                try { hidden = localStorage.getItem("efham-presence-hidden") === "true"; } catch (error) {}
                try { localStorage.setItem("efham-presence-hidden", String(!hidden)); } catch (error) {}
                updateConnection();
            };
            indicator.addEventListener("click", toggleHidden);
            indicator.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleHidden();
                }
            });
        }

        updateConnection();

    }

    // Protect profile page
    async function checkAuthentication() {

        if (!window.Auth) {
            window.location.href = "login.html";
            return false;
        }

        try {

            currentUser = await Auth.getCurrentUser();

            if (!currentUser) {
                window.location.href = "login.html";
                return false;
            }

            return true;

        } catch (error) {

            console.error("Authentication check failed:", error);

            window.location.href = "login.html";

            return false;

        }

    }

    // Initialize
    async function init() {

        const authenticated = await checkAuthentication();

        if (!authenticated) return;

        renderProfile(currentUser);

        const avatarInput = $("avatarUpload");
        if (avatarInput) avatarInput.addEventListener("change", uploadAvatar);

        const profileForm = $("profileForm");
        if (profileForm) {
            profileForm.addEventListener("submit", saveProfile);
        }

        setupMobileNavigation();
        setupLogout();
        setupConnectionStatus();

        try {

            await loadStatistics();

        } catch (error) {

            console.error("Statistics loading failed:", error);

            showMessage(
                "مش قادرين نحمّل إحصائياتك الدراسية.",
                "error"
            );

        }

    }

    return {
        init,
        renderProfile,
        loadStatistics,
        updateConnection
    };

})();

window.StudyHubProfile = StudyHubProfile;

document.addEventListener("DOMContentLoaded", () => {
    StudyHubProfile.init();
});
