/* ========================================
   STUDYHUB EGYPT
   PROFILE CONTROLLER
   100% OFFLINE
======================================== */

const StudyHubProfile = (() => {

    let currentUser = null;
    let pendingPhoneChange = null;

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
        if ($("accountPhone")) {
            $("accountPhone").value = user.phone || "";
            $("accountPhone").placeholder = user.phone ? "" : "لم يُضف رقم هاتف بعد";
        }
        if ($("startPhoneChange")) {
            $("startPhoneChange").textContent = user.phone ? "تغيير رقم الهاتف" : "إضافة رقم الهاتف";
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

    async function loadStudyPlan() {
        if (!window.SupabaseClient || !currentUser?.id) return;
        const { data, error } = await SupabaseClient.from("profiles")
            .select("grade,academic_track,selected_subjects,available_days,study_hours_per_day")
            .eq("id", currentUser.id).maybeSingle();
        if (error) throw error;
        const grades={7:"الصف الأول الإعدادي",8:"الصف الثاني الإعدادي",9:"الصف الثالث الإعدادي",10:"الصف الأول الثانوي",11:"الصف الثاني الثانوي",12:"الصف الثالث الثانوي"};
        const tracks={medicine:"الطب وعلوم الحياة",engineering:"الهندسة وعلوم الحاسب",business:"الأعمال",arts:"الآداب والفنون"};
        const days={saturday:"السبت",sunday:"الأحد",monday:"الاثنين",tuesday:"الثلاثاء",wednesday:"الأربعاء",thursday:"الخميس",friday:"الجمعة"};
        $("profileGrade").textContent=grades[data?.grade]||"لم تحدد بعد";
        $("profileTrack").textContent=tracks[data?.academic_track]||(data?.grade<=9?"لا يوجد مسار محدد":"لم يحدد بعد");
        $("profileSubjects").textContent=(data?.selected_subjects||[]).join("، ")||"لم تحدد بعد";
        $("profileDays").textContent=(data?.available_days||[]).map(day=>days[day]||day).join("، ")||"لم تحدد بعد";
        $("profileHours").textContent=data?.study_hours_per_day?Number(data.study_hours_per_day).toLocaleString("ar-EG")+" ساعة":"لم تحدد بعد";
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

            try {
            await loadStudyPlan();
        } catch (studyError) {
            console.error("تعذر تحميل الخطة الدراسية:", studyError);
            showMessage("تعذر تحميل بيانات خطتك الدراسية.", "error");
        }


            showMessage("اتحدّث الاسم بنجاح.", "success");

        } catch (error) {

            console.error("تعذر تحديث الملف الشخصي:", error);

            showMessage(
                error.message || "حدث خطأ أثناء تحديث الحساب.",
                "error"
            );

        }

    }


    function showEmailChangeMessage(text, type = "info") {
        const message = $("emailChangeMessage");
        if (!message) return;
        message.textContent = text;
        message.classList.remove("success", "error");
        if (type === "success") message.classList.add("success");
        if (type === "error") message.classList.add("error");
    }

    function resetEmailChangeForm() {
        if ($("emailChangeFields")) $("emailChangeFields").hidden = true;
        if ($("startEmailChange")) {
            $("startEmailChange").hidden = false;
            $("startEmailChange").setAttribute("aria-expanded", "false");
        }
        if ($("newEmail")) {
            $("newEmail").disabled = false;
            $("newEmail").value = "";
        }
        if ($("requestEmailChangeCode")) $("requestEmailChangeCode").disabled = false;
    }

    async function submitEmailChange() {
        const email = $("newEmail")?.value.trim().toLowerCase() || "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showEmailChangeMessage("اكتب بريدًا إلكترونيًا صحيحًا.", "error");
            return;
        }
        if (email === (currentUser?.email || "").toLowerCase()) {
            showEmailChangeMessage("هذا هو بريد حسابك الحالي.", "error");
            return;
        }
        if (!window.Auth?.requestEmailChange) {
            showEmailChangeMessage("خدمة التحقق غير متاحة حاليًا.", "error");
            return;
        }

        const button = $("requestEmailChangeCode");
        button.disabled = true;
        try {
            const result = await Auth.requestEmailChange(email);
            if (!result?.success) throw new Error(result?.message || "تعذر إرسال رسالة التأكيد.");
            resetEmailChangeForm();
            showEmailChangeMessage(
                result.emailChangedImmediately
                    ? "تم تغيير البريد الإلكتروني بنجاح."
                    : "أرسلنا رسالة تأكيد إلى بريدك الجديد. افتح الرسالة واضغط رابط التأكيد لإكمال التغيير.",
                "success"
            );
        } catch (error) {
            showEmailChangeMessage(error.message || "تعذر إرسال رسالة التأكيد.", "error");
        } finally {
            button.disabled = false;
        }
    }

    function setupEmailChange() {
        $("startEmailChange")?.addEventListener("click", () => {
            $("emailChangeFields").hidden = false;
            $("startEmailChange").hidden = true;
            $("startEmailChange").setAttribute("aria-expanded", "true");
            $("newEmail").focus();
        });
        $("cancelEmailChange")?.addEventListener("click", () => {
            resetEmailChangeForm();
            showEmailChangeMessage("");
        });
        $("requestEmailChangeCode")?.addEventListener("click", submitEmailChange);
    }

    function showPhoneChangeMessage(text, type = "info") {
        const message = $("phoneChangeMessage");
        if (!message) return;
        message.textContent = text;
        message.classList.remove("success", "error");
        if (type === "success") message.classList.add("success");
        if (type === "error") message.classList.add("error");
    }

    function resetPhoneChangeForm() {
        pendingPhoneChange = null;
        if ($("phoneChangeFields")) $("phoneChangeFields").hidden = true;
        if ($("startPhoneChange")) {
            $("startPhoneChange").hidden = false;
            $("startPhoneChange").setAttribute("aria-expanded", "false");
        }
        if ($("phoneOtpField")) $("phoneOtpField").hidden = true;
        if ($("phoneOtp")) $("phoneOtp").value = "";
        if ($("verifyPhoneOtp")) $("verifyPhoneOtp").hidden = true;
        if ($("sendPhoneOtp")) {
            $("sendPhoneOtp").hidden = false;
            $("sendPhoneOtp").disabled = false;
        }
        if ($("changePhone")) {
            $("changePhone").disabled = false;
            $("changePhone").value = currentUser?.phone || "";
        }
    }

    async function sendPhoneOtp() {
        const phone = ($("changePhone")?.value || "").trim().replace(/[\s()-]/g, "");
        if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
            showPhoneChangeMessage("اكتب رقم الهاتف بصيغة دولية تبدأ بعلامة + ورمز الدولة.", "error");
            return;
        }
        if (phone === (currentUser?.phone || "")) {
            showPhoneChangeMessage("هذا هو رقم هاتفك الحالي المؤكد. اكتب رقمًا جديدًا.", "error");
            return;
        }
        if (!window.Auth?.requestPhoneChangeVerification) {
            showPhoneChangeMessage("خدمة التحقق غير متاحة حاليًا.", "error");
            return;
        }

        const button = $("sendPhoneOtp");
        button.disabled = true;
        try {
            const result = await Auth.requestPhoneChangeVerification(phone);
            if (!result?.success) throw new Error(result?.message || "تعذر إرسال رمز SMS.");
            pendingPhoneChange = phone;
            $("changePhone").disabled = true;
            $("phoneOtpField").hidden = false;
            $("sendPhoneOtp").hidden = true;
            $("verifyPhoneOtp").hidden = false;
            $("phoneOtp").focus();
            showPhoneChangeMessage("أرسلنا رمز التحقق إلى هاتفك برسالة SMS. أدخل الرمز لتأكيد الرقم.", "success");
        } catch (error) {
            showPhoneChangeMessage(error.message || "تعذر إرسال رمز SMS.", "error");
        } finally {
            button.disabled = false;
        }
    }

    async function verifyPhoneOtp(event) {
        event.preventDefault();
        if (!pendingPhoneChange) return;
        const token = $("phoneOtp")?.value.trim() || "";
        if (!/^\d{6,10}$/.test(token)) {
            showPhoneChangeMessage("اكتب رمز التحقق المكوّن من 6 إلى 10 أرقام.", "error");
            return;
        }
        if (!window.Auth?.verifyPhoneChangeOtp) {
            showPhoneChangeMessage("خدمة التحقق غير متاحة حاليًا.", "error");
            return;
        }

        const button = $("verifyPhoneOtp");
        button.disabled = true;
        try {
            const result = await Auth.verifyPhoneChangeOtp({
                phone: pendingPhoneChange,
                token
            });
            if (!result?.success) throw new Error(result?.message || "تعذر تأكيد الهاتف.");
            currentUser = await Auth.getCurrentUser();
            renderProfile(currentUser);
            resetPhoneChangeForm();
            showPhoneChangeMessage("تم تأكيد رقم هاتفك بنجاح.", "success");
        } catch (error) {
            showPhoneChangeMessage(error.message || "تعذر تأكيد الهاتف.", "error");
        } finally {
            button.disabled = false;
        }
    }

    function setupPhoneChange() {
        $("startPhoneChange")?.addEventListener("click", () => {
            $("phoneChangeFields").hidden = false;
            $("startPhoneChange").hidden = true;
            $("startPhoneChange").setAttribute("aria-expanded", "true");
            $("changePhone").focus();
        });
        $("cancelPhoneChange")?.addEventListener("click", () => {
            resetPhoneChangeForm();
            showPhoneChangeMessage("");
        });
        $("sendPhoneOtp")?.addEventListener("click", sendPhoneOtp);
        $("verifyPhoneOtp")?.addEventListener("click", verifyPhoneOtp);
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

        try {
            await loadStudyPlan();
        } catch (error) {
            console.error("Study plan loading failed:", error);
        }

        const avatarInput = $("avatarUpload");
        if (avatarInput) avatarInput.addEventListener("change", uploadAvatar);

        const profileForm = $("profileForm");
        if (profileForm) {
            profileForm.addEventListener("submit", saveProfile);
        }
        setupEmailChange();
        setupPhoneChange();

        setupMobileNavigation();
        setupLogout();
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
        loadStudyPlan
    };

})();

window.StudyHubProfile = StudyHubProfile;

document.addEventListener("DOMContentLoaded", () => {
    StudyHubProfile.init();
});
