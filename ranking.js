(() => {
    const $ = id => document.getElementById(id);

    function makeAvatar(name, url) {
        if (url) {
            const image = document.createElement("img");
            image.className = "ranking-avatar";
            image.src = url;
            image.alt = "";
            image.referrerPolicy = "no-referrer";
            image.onerror = () => { image.remove(); };
            return image;
        }
        const fallback = document.createElement("div");
        fallback.className = "ranking-avatar";
        fallback.textContent = (name || "ط").trim().charAt(0).toUpperCase();
        return fallback;
    }

    function renderRows(rows, currentUserId) {
        const list = $("rankingList");
        list.replaceChildren();
        if (!rows.length) {
            const empty = document.createElement("div");
            empty.className = "ranking-empty";
            const title = document.createElement("strong");
            title.textContent = "لا توجد نتائج في التصنيف بعد";
            const description = document.createElement("span");
            description.textContent = "أكمل اختبارًا واحفظ نتيجتك لتظهر هنا.";
            empty.append(title, description);
            list.appendChild(empty);
            return;
        }

        rows.forEach((student, index) => {
            const row = document.createElement("div");
            row.className = "ranking-row" + (student.user_id === currentUserId ? " me" : "");
            const position = document.createElement("div");
            position.className = "ranking-position";
            position.textContent = String(index + 1);
            const identity = document.createElement("div");
            identity.className = "ranking-student";
            identity.appendChild(makeAvatar(student.full_name, student.avatar_url));
            const nameWrap = document.createElement("div");
            nameWrap.style.minWidth = "0";
            const name = document.createElement("div");
            name.className = "ranking-name";
            name.textContent = student.full_name || "طالب";
            nameWrap.appendChild(name);
            if (student.user_id === currentUserId) {
                const you = document.createElement("div");
                you.className = "ranking-you";
                you.textContent = "أنت";
                nameWrap.appendChild(you);
            }
            identity.appendChild(nameWrap);

            const average = document.createElement("div");
            average.className = "ranking-value";
            average.textContent = Math.round(Number(student.average_percentage)) + "%";
            const averageLabel = document.createElement("small");
            averageLabel.textContent = "المتوسط";
            average.appendChild(averageLabel);

            const level = document.createElement("div");
            level.className = "ranking-value";
            level.textContent = "المستوى " + String(student.level || 1);
            const levelLabel = document.createElement("small");
            levelLabel.textContent = String(student.level_points || 0) + " نقاط";
            level.appendChild(levelLabel);

            const exams = document.createElement("div");
            exams.className = "ranking-value";
            exams.textContent = String(student.exams_count);
            const examsLabel = document.createElement("small");
            examsLabel.textContent = "اختبارات";
            exams.appendChild(examsLabel);

            row.append(position, identity, level, average, exams);
            list.appendChild(row);
        });
    }

    async function init() {
        const list = $("rankingList");
        try {
            let user = null;
            try { await Auth.ready; user = await Auth.getCurrentUser(); } catch (_) {}
            const avatar = $("rankingUserAvatar");
            const logout = $("logoutButton");
            if (logout && user) logout.hidden = false;
            if (avatar && user) {
                avatar.hidden = false;
                if (user.avatarUrl) {
                    avatar.textContent = "";
                    const image = document.createElement("img");
                    image.src = user.avatarUrl;
                    image.alt = "";
                    image.style.width = "100%";
                    image.style.height = "100%";
                    image.style.objectFit = "cover";
                    image.style.borderRadius = "50%";
                    avatar.appendChild(image);
                } else {
                    avatar.textContent = (user.name || "ط").trim().charAt(0).toUpperCase();
                }
            }

            const { data, error } = await SupabaseClient
                .from("student_rankings")
                .select("user_id, full_name, avatar_url, exams_count, average_percentage, best_percentage, level, level_points")
                .order("level", { ascending: false })
                .order("level_points", { ascending: false })
                .order("average_percentage", { ascending: false })
                .limit(100);
            if (error) throw error;

            const rows = data || [];
            $("rankingStudents").textContent = String(rows.length);
            $("rankingExams").textContent = String(rows.reduce((sum, row) => sum + Number(row.exams_count || 0), 0));
            const average = rows.length
                ? Math.round(rows.reduce((sum, row) => sum + Number(row.average_percentage || 0), 0) / rows.length)
                : 0;
            $("rankingAverage").textContent = rows.length ? average + "%" : "—";

            renderRows(rows, user?.id || null);
        } catch (error) {
            console.error("Ranking load failed:", error);
            list.replaceChildren();
            const empty = document.createElement("div");
            empty.className = "ranking-empty";
            const title = document.createElement("strong");
            title.textContent = "تعذر تحميل التصنيف";
            const description = document.createElement("span");
            description.textContent = "تحقق من اتصالك بالإنترنت ثم أعد تحميل الصفحة.";
            empty.append(title, description);
            list.appendChild(empty);
        }
    }

    document.addEventListener("DOMContentLoaded", init);
})();