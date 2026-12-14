/* ========================================
   STUDYHUB EGYPT
   STUDENT DASHBOARD
======================================== */

const Dashboard = (() => {

    let currentUser = null;

    function updateElement(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value;
    }

    function loadUser(user) {
        const firstName = (user.name || "طالب").trim().split(/\s+/)[0];
        updateElement("welcomeMessage", `أهلاً يا ${firstName}!`);
        updateElement("userAvatar", firstName.charAt(0) || "ط");

        const avatar = document.getElementById("userAvatar");
        if (avatar) avatar.title = user.name;
    }

    async function loadStatistics() {
        if (!currentUser) return;

        const statistics = await StudyHubDB.getStatistics(currentUser.id);
        const quizResults = statistics.quizResults;
        const average = quizResults.length
            ? Math.round(
                quizResults.reduce(
                    (sum, result) => sum + result.percentage,
                    0
                ) / quizResults.length
            )
            : 0;
        const totalLessons = await StudyHubDB.getAll("lessons");
        const percentage = totalLessons.length
            ? Math.round(
                (statistics.completedLessons / totalLessons.length) * 100
            )
            : 0;

        updateElement("subjectsCount", statistics.subjects);
        updateElement("quizzesCount", quizResults.length);
        updateElement("averageScore", `${average}%`);
        updateElement("completedLessons", statistics.completedLessons);
        updateElement("progressPercentage", `${percentage}%`);

        const progressFill = document.getElementById("progressFill");
        const progressBar = document.getElementById("progressBar");
        if (progressFill) progressFill.style.width = `${percentage}%`;
        if (progressBar) {
            progressBar.setAttribute("aria-valuenow", percentage);
        }
    }

    async function loadSubjects() {
        const container = document.getElementById("subjectsGrid");
        if (!container) return;

        const subjects = await StudyHubEducation.getSubjects();
        container.replaceChildren();

        subjects.forEach(subject => {
            const link = document.createElement("a");
            link.className = "subject-card";
            link.href = `./subjects?subject=${encodeURIComponent(subject.id)}`;

            const icon = document.createElement("div");
            icon.className = "subject-icon";
            icon.textContent = subject.icon || "📚";

            const title = document.createElement("h3");
            title.textContent = subject.name;

            const description = document.createElement("p");
            description.textContent = subject.description || "";

            link.append(icon, title, description);
            container.appendChild(link);
        });
    }

    async function loadActivity() {
        const container = document.getElementById("activityList");
        if (!container || !currentUser) return;

        const activities = await StudyHubDB.find(
            "activity",
            activity => activity.userId === currentUser.id
        );
        activities.sort((first, second) =>
            new Date(second.date) - new Date(first.date)
        );
        container.replaceChildren();

        if (activities.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty-state";

            const heading = document.createElement("h3");
            heading.textContent = "لا توجد أنشطة حديثة";

            const description = document.createElement("p");
            description.textContent =
                "ابدأ الدراسة أو أجب عن اختبار، وستظهر أنشطتك هنا.";

            empty.append(heading, description);
            container.appendChild(empty);
            return;
        }

        activities.slice(0, 5).forEach(activity => {
            const item = document.createElement("div");
            item.className = "activity-item";

            const icon = document.createElement("div");
            icon.className = "activity-icon";
            icon.textContent = activity.type === "quiz" ? "✎" : "📖";

            const details = document.createElement("div");
            details.className = "activity-details";

            const heading = document.createElement("h4");
            heading.textContent = activity.title || "نشاط دراسي";

            const description = document.createElement("p");
            description.textContent = activity.date
                ? new Date(activity.date).toLocaleString("ar-EG")
                : "من قريب";

            details.append(heading, description);
            item.append(icon, details);
            container.appendChild(item);
        });
    }

    async function addActivity(title, type = "study") {
        if (!currentUser) return false;
        await StudyHubDB.addActivity(title, type, currentUser.id);
        await loadActivity();
        return true;
    }

    async function completeLesson(lessonId) {
        if (!currentUser || !lessonId) return false;
        await StudyHubDB.completeLesson(lessonId, currentUser.id);
        await refresh();
        return true;
    }

    async function saveQuizResult(result) {
        if (!currentUser) return false;
        const saved = await StudyHubDB.saveQuizResult({
            ...result,
            userId: currentUser.id
        });
        await StudyHubDB.addActivity(
            `خلصت اختبار: ${result.title || "مراجعة"}`,
            "quiz",
            currentUser.id
        );
        await refresh();
        return saved;
    }

    async function updateProgress(subjectId, completed, total) {
        if (!currentUser) return false;
        await StudyHubDB.saveProgress(
            subjectId,
            completed,
            total,
            currentUser.id
        );
        await loadStatistics();
        return true;
    }

    async function refresh() {
        await Promise.all([
            loadStatistics(),
            loadSubjects(),
            loadActivity()
        ]);
    }

    async function init() {
        try {
            if (!window.Auth || !window.StudyHubDB || !window.StudyHubEducation) {
                throw new Error("تعذر تحميل مكونات المنصة.");
            }

            await Auth.ready;
            currentUser = await Auth.getCurrentUser();
            if (!currentUser) {
                window.location.href = "./login";
                return;
            }

            await StudyHubDB.init();
            await StudyHubEducation.init();
            loadUser(currentUser);
            await refresh();
            console.log("تم تحميل لوحة التحكم.");
        } catch (error) {
            console.error("تعذر تحميل لوحة التحكم:", error);
            updateElement("welcomeMessage", "حدث خطأ أثناء تحميل لوحة التحكم.");
        }
    }

    return {
        init,
        refresh,
        addActivity,
        completeLesson,
        saveQuizResult,
        updateProgress,
        getCurrentUser: () => currentUser
    };

})();

document.addEventListener("DOMContentLoaded", () => {
    Dashboard.init();
});

window.StudyHubDashboard = Dashboard;
