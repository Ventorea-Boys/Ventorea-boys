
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

        if ($("profileAvatar")) {
            $("profileAvatar").textContent = initial;
        }

        if ($("topAvatar")) {
            $("topAvatar").textContent = initial;
        }

        if ($("userAvatar")) {
            $("userAvatar").textContent = initial;
        }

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

    // Connection status
    function updateConnection() {

        const indicator = $("connectionIcon");

        if (!indicator) return;

        indicator.textContent = navigator.onLine
            ? "● متصل"
            : "● غير متصل";

    }

    function setupConnectionStatus() {

        window.addEventListener("online", updateConnection);
        window.addEventListener("offline", updateConnection);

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
