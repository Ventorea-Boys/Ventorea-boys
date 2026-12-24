/* StudyHub authentication powered by Supabase Auth.
   The publishable key is safe for browser use; never put a service-role key here. */
(() => {
    const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
    const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6";

    if (!window.supabase?.createClient) {
        console.error("Supabase JS did not load. Check the CDN connection.");
        window.Auth = {
            init: async () => { throw new Error("تعذر تحميل خدمة تسجيل الدخول."); },
            loginWithGoogle: async () => ({ success: false, message: "تعذر تحميل خدمة تسجيل الدخول. حدّث الصفحة وحاول مرة أخرى." }),
            getCurrentUser: async () => null
        };
        return;
    }

    const client = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                autoRefreshToken: true,
                persistSession: true,
                detectSessionInUrl: true
            }
        }
    );

    const ADMIN_EMAIL = "yoyo.mohammed.zakarea@gmail.com";
    const AUDIT_EVENT_FIELDS = Object.freeze({
        document_uploaded: ["file_size_bytes"], document_replaced: ["file_size_bytes"],
        quiz_generated: ["question_count"], quiz_submitted: ["question_count", "score_percentage"],
        quiz_abandoned: ["question_count"]
    });
    const AUDIT_EVENT_TYPES = new Set([
        "session_started", "session_ended", "account_created", "profile_updated", "auth_failed",
        "document_uploaded", "document_upload_failed", "document_renamed", "document_replaced", "document_replace_failed", "document_deleted", "document_delete_failed",
        "summary_requested", "summary_started", "summary_completed", "summary_failed", "question_asked", "pdf_extraction_started", "pdf_extraction_completed", "pdf_extraction_failed", "summary_saved", "summary_deleted", "folder_created", "system_error",
        "quiz_generated", "quiz_submitted", "quiz_abandoned", "lesson_completed"
    ]);

    async function recordActivity(eventType, details = {}) {
        try {
            if (!AUDIT_EVENT_TYPES.has(eventType)) return false;
            const { data, error } = await client.auth.getUser();
            if (error || !data.user) return false;
            const row = { user_id: data.user.id, event_type: eventType };
            for (const field of AUDIT_EVENT_FIELDS[eventType] || []) {
                const value = Number(details[field]);
                if (!Number.isSafeInteger(value)) continue;
                if (field === "file_size_bytes" && value >= 0) row[field] = value;
                if (field === "question_count" && value >= 1 && value <= 200) row[field] = value;
                if (field === "score_percentage" && value >= 0 && value <= 100) row[field] = value;
            }
            const { error: insertError } = await client.from("admin_activity_logs").insert(row);
            return !insertError;
        } catch {
            return false;
        }
    }

    function recordSessionStarted(userId) {
        try {
            const marker = "efham-activity-session:" + userId;
            if (sessionStorage.getItem(marker) === "1") return;
            sessionStorage.setItem(marker, "1");
        } catch { /* Continue if session storage is unavailable. */ }
        void recordActivity("session_started");
    }

    function addAdminNavigation(user) {
        if ((user?.email || "").trim().toLowerCase() !== ADMIN_EMAIL) return;
        document.querySelectorAll(".sidebar-nav").forEach(nav => {
            const existing = nav.querySelector("[data-admin-nav]");
            if (existing) { existing.hidden = false; return; }
            const link = document.createElement("a");
            link.href = "./admin";
            link.dataset.adminNav = "true";
            link.textContent = "الإدارة";
            const path = location.pathname.replace(/\/+$/, "").toLowerCase();
            if (path.endsWith("/admin") || path.endsWith("/admin.html")) link.classList.add("active");
            nav.append(link);
        });
    }

    function toPublicUser(user, profile = null) {
        if (!user) return null;
        const metadata = user.user_metadata || {};
        return {
            id: user.id,
            name: profile?.full_name || metadata.full_name || metadata.name || user.email?.split("@")[0] || "طالب",
            avatarUrl: metadata.avatar_url || "",
            email: user.email || "",
            phone: user.phone || "",
            createdAt: user.created_at || null
        };
    }

    async function getProfile(userId) {
        const { data, error } = await client
            .from("profiles")
            .select("id, full_name, created_at")
            .eq("id", userId)
            .maybeSingle();
        if (error) throw error;
        return data;
    }

    async function init() {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (data.session?.user) {
            try { await getProfile(data.session.user.id); }
            catch (profileError) { console.warn("Profile will be created by the signup trigger:", profileError.message); }
        }
        return true;
    }

    function getAuthRedirectUrl() {
        const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
        const base = isLocal ? window.location.origin : "https://www.efham.pro";
        return base + "/login";
    }

    async function resendSignupConfirmation(email) {
        try {
            email = email?.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "")) {
                throw new Error("اكتب بريدًا إلكترونيًا صحيحًا أولًا.");
            }

            const { error } = await client.auth.resend({
                type: "signup",
                email,
                options: { emailRedirectTo: getAuthRedirectUrl() }
            });
            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error("Resending confirmation email failed:", error);
            return { success: false, message: error.message || "تعذر إرسال رسالة التأكيد الآن." };
        }
    }

    async function register({ name, email, password }) {
        try {
            name = name?.trim();
            email = email?.trim().toLowerCase();
            if (!name || name.length < 2 || name.length > 50) throw new Error("اكتب اسمًا من حرفين إلى 50 حرفًا.");
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "")) throw new Error("اكتب بريدًا إلكترونيًا صحيحًا.");
            if (!password || password.length < 8 || password.length > 128) throw new Error("كلمة المرور لازم تكون من 8 إلى 128 حرفًا.");

            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: name },
                    emailRedirectTo: getAuthRedirectUrl()
                }
            });
            if (error) throw error;

            if (!data.session) {
                return {
                    success: true,
                    needsEmailConfirmation: true,
                    message: "تم إنشاء الحساب. افتح بريدك الإلكتروني واضغط رابط التأكيد قبل تسجيل الدخول."
                };
            }

            void recordActivity("account_created");
            recordSessionStarted(data.user.id);
            return { success: true, user: toPublicUser(data.user, { full_name: name }) };
        } catch (error) {
            console.error("StudyHub registration failed:", error);
            return { success: false, message: error.message || "تعذر إنشاء الحساب." };
        }
    }

    async function login(email, password) {
        try {
            email = email?.trim().toLowerCase();
            if (!email || !password) throw new Error("اكتب البريد الإلكتروني وكلمة المرور.");

            const { data, error } = await client.auth.signInWithPassword({ email, password });
            if (error) throw error;

            let profile = null;
            try { profile = await getProfile(data.user.id); }
            catch (profileError) { console.warn("Could not load profile:", profileError.message); }

            recordSessionStarted(data.user.id);
            return { success: true, user: toPublicUser(data.user, profile) };
        } catch (error) {
            console.error("StudyHub login failed:", error);
            if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                try { await client.functions.invoke("audit-login-failure", { body: { email } }); } catch { /* Login remains available if audit logging fails. */ }
            }
            return { success: false, message: error.message || "تعذر تسجيل الدخول." };
        }
    }

    async function loginWithGoogle() {
        try {
            const requestedNext = new URLSearchParams(window.location.search).get("next");
            const safeNext = requestedNext === "/environment-testing" ? requestedNext : "/dashboard";
            const redirectTo = new URL(safeNext, window.location.origin).href;
            const { error } = await client.auth.signInWithOAuth({
                provider: "google",
                options: {
                    redirectTo,
                    queryParams: { prompt: "select_account" }
                }
            });
            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error("Google sign-in failed:", error);
            return { success: false, message: error.message || "تعذر تسجيل الدخول باستخدام Google." };
        }
    }

    async function getCurrentUser() {
        const { data, error } = await client.auth.getUser();
        if (error && error.name !== "AuthSessionMissingError") throw error;
        if (!data.user) return null;
        let profile = null;
        try { profile = await getProfile(data.user.id); }
        catch (profileError) { console.warn("Could not load profile:", profileError.message); }
        return toPublicUser(data.user, profile);
    }

    async function updateProfile({ name }) {
        try {
            name = name?.trim();
            if (!name || name.length < 2 || name.length > 50) throw new Error("الاسم لازم يكون من حرفين إلى 50 حرفًا.");
            const { data: userData, error: userError } = await client.auth.getUser();
            if (userError) throw userError;
            if (!userData.user) throw new Error("سجّل دخولك الأول.");

            const { error: metadataError } = await client.auth.updateUser({
                data: { full_name: name }
            });
            if (metadataError) throw metadataError;

            const { error: profileError } = await client.from("profiles").update({
                full_name: name,
                updated_at: new Date().toISOString()
            }).eq("id", userData.user.id);
            if (profileError) throw profileError;

            void recordActivity("profile_updated");
            return { success: true, message: "اتحدّث الاسم بنجاح.", user: toPublicUser({ ...userData.user, user_metadata: { ...userData.user.user_metadata, full_name: name } }, { full_name: name }) };
        } catch (error) {
            console.error("StudyHub profile update failed:", error);
            return { success: false, message: error.message || "تعذر تحديث الملف الشخصي." };
        }
    }

    async function updateAvatar(avatarUrl) {
        try {
            if (typeof avatarUrl !== "string" || !avatarUrl.startsWith(SUPABASE_URL + "/storage/v1/object/public/avatars/")) {
                throw new Error("رابط الصورة غير صالح.");
            }
            const { data, error } = await client.auth.updateUser({
                data: { avatar_url: avatarUrl }
            });
            if (error) throw error;

            const { error: profileError } = await client.from("profiles").update({
                avatar_url: avatarUrl,
                updated_at: new Date().toISOString()
            }).eq("id", data.user.id);
            if (profileError) throw profileError;

            void recordActivity("profile_updated");
            return { success: true, user: toPublicUser(data.user) };
        } catch (error) {
            console.error("Avatar update failed:", error);
            return { success: false, message: error.message || "تعذر تحديث الصورة الشخصية." };
        }
    }


    function normalizePhoneValue(value) {
        return String(value || "").trim().replace(/[\s()-]/g, "");
    }

    // Translate Supabase / Vonage phone errors into clear Arabic guidance.
    function describePhoneError(error) {
        const code = String(error?.code || "");
        const message = String(error?.message || "").toLowerCase();
        if (code === "over_sms_send_rate_limit" || message.includes("rate limit")) {
            return "أُرسلت رموز كثيرة في وقت قصير. انتظر دقيقة واحدة ثم أعد الإرسال.";
        }
        if (message.includes("provider") && (message.includes("not enabled") || message.includes("not configured") || message.includes("disabled"))) {
            return "مزوّد الهاتف غير مفعّل في Supabase. افتح Dashboard ← Authentication ← Providers ← Phone وفعّل Phone provider مع بيانات Vonage.";
        }
        if (message.includes("sms")) {
            return "فشل إرسال الرسالة عبر Vonage. راجع API Key و API Secret ورقم From في إعدادات Phone، وسجل Vonage (Logs ← SMS) لمعرفة السبب.";
        }
        if (code === "phone_exists" || message.includes("already been registered") || message.includes("already exists")) {
            return "هذا الرقم مسجّل بالفعل في حساب آخر.";
        }
        return error?.message || "تعذر إرسال رمز SMS.";
    }

    async function requestPhoneChangeVerification(phone) {
        try {
            phone = normalizePhoneValue(phone);
            if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
                throw new Error("اكتب رقم الهاتف بصيغة دولية تبدأ بعلامة + ورمز الدولة.");
            }
            const { data: current, error: currentError } = await client.auth.getUser();
            if (currentError) throw currentError;
            if (!current.user) throw new Error("سجّل دخولك أولًا.");

            const currentPhone = normalizePhoneValue(current.user.phone);
            if (currentPhone === phone) {
                const { error } = await client.auth.signInWithOtp({
                    phone,
                    options: { shouldCreateUser: false }
                });
                if (error) throw new Error(describePhoneError(error));
                return {
                    success: true,
                    verificationType: "sms",
                    userId: current.user.id
                };
            }

            const { data, error } = await client.auth.updateUser({ phone });
            if (error) {
                console.warn("Supabase rejected the phone change:", error.status, error.code, error.message);
                throw new Error(describePhoneError(error));
            }

            const updatedUser = data?.user || {};
            if (normalizePhoneValue(updatedUser.new_phone) === phone) {
                // Supabase accepted the change and is waiting for the phone_change OTP on the new number.
                return {
                    success: true,
                    verificationType: "phone_change",
                    userId: current.user.id
                };
            }
            if (normalizePhoneValue(updatedUser.phone) === phone && updatedUser.phone_confirmed_at) {
                // "Confirm phone" is disabled in Supabase, so the number was saved and confirmed directly without any SMS.
                return {
                    success: true,
                    verificationType: "immediate",
                    userId: current.user.id
                };
            }

            // updateUser resolved without an error. Supabase versions/configurations may omit
            // new_phone from the returned User even when the phone-change OTP was accepted.
            // Treat the successful response as a pending phone_change instead of showing a
            // misleading configuration error. If delivery fails, Auth/Vonage logs will show why.
            if (updatedUser.id === current.user.id) {
                return {
                    success: true,
                    verificationType: "phone_change",
                    userId: current.user.id
                };
            }

            throw new Error("لم يؤكد Supabase بدء التحقق من الرقم. راجع سجل Auth في Supabase لمعرفة رد الطلب قبل إعادة المحاولة.");
        } catch (error) {
            console.error("Phone verification request failed:", error);
            return { success: false, message: error.message || "تعذر إرسال رمز SMS." };
        }
    }

    async function verifyPhoneChangeOtp({ phone, token, verificationType = "phone_change", userId }) {
        try {
            phone = String(phone || "").trim().replace(/[\s()-]/g, "");
            token = String(token || "").trim();
            if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6,10}$/.test(token)) {
                throw new Error("رقم الهاتف أو رمز التحقق غير صالح.");
            }
            const type = verificationType === "sms" ? "sms" : "phone_change";
            const { data, error } = await client.auth.verifyOtp({
                phone,
                token,
                type
            });
            if (error) throw error;
            if (!data?.user || data.user.id !== userId || data.user.phone !== phone || !data.user.phone_confirmed_at) {
                if (data?.user?.id && data.user.id !== userId) {
                    await client.auth.signOut();
                    throw new Error("لم يتم تأكيد الهاتف لهذا الحساب. سجّل الدخول مرة أخرى ثم حاول.");
                }
                throw new Error("لم يتم تأكيد رقم الهاتف.");
            }
            return { success: true, user: toPublicUser(data.user) };
        } catch (error) {
            console.error("Phone verification failed:", error);
            return { success: false, message: error.message || "تعذر تأكيد الهاتف." };
        }
    }

    async function requestEmailChange(email) {
        try {
            email = String(email || "").trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                throw new Error("اكتب بريدًا إلكترونيًا صحيحًا.");
            }
            const { data: current, error: currentError } = await client.auth.getUser();
            if (currentError) throw currentError;
            if (!current.user) throw new Error("سجّل دخولك أولًا.");
            if (email === String(current.user.email || "").toLowerCase()) {
                throw new Error("هذا هو بريد حسابك الحالي.");
            }
            const { data, error } = await client.auth.updateUser({ email });
            if (error) throw error;
            void recordActivity("profile_updated");
            const changedImmediately = data?.user?.email?.toLowerCase() === email;
            return { success: true, emailChangedImmediately: changedImmediately };
        } catch (error) {
            console.error("Email change request failed:", error);
            return { success: false, message: error.message || "تعذر تغيير البريد الإلكتروني." };
        }
    }

    async function resetPassword(email) {
        const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
            redirectTo: getAuthRedirectUrl().replace(/\/login$/, "/reset-password")
        });
        if (error) throw error;
        return true;
    }

    async function updatePassword(password) {
        try {
            if (!password || password.length < 8 || password.length > 128) {
                throw new Error("كلمة المرور لازم تكون من 8 إلى 128 حرفًا.");
            }
            const { data: sessionData, error: sessionError } = await client.auth.getSession();
            if (sessionError) throw sessionError;
            if (!sessionData.session) {
                throw new Error("رابط إعادة التعيين غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.");
            }
            const { error } = await client.auth.updateUser({ password });
            if (error) throw error;
            return { success: true, message: "تم تغيير كلمة المرور بنجاح." };
        } catch (error) {
            console.error("Password update failed:", error);
            return { success: false, message: error.message || "تعذر تغيير كلمة المرور." };
        }
    }

    async function logout() {
        try { await recordActivity("session_ended"); } catch { /* Keep logout available if logging fails. */ }
        const { error } = await client.auth.signOut();
        if (error) console.error("Supabase sign out failed:", error);
        window.location.href = "./";
    }

    async function requireAuth() {
        const user = await getCurrentUser();
        if (!user) {
            window.location.href = "./login";
            return null;
        }
        return user;
    }

    window.SupabaseClient = client;
    window.AdminActivity = { record: recordActivity };
    window.Auth = {
        init, register, login, loginWithGoogle, logout, getCurrentUser,
        updateProfile, updateAvatar, requestPhoneChangeVerification, verifyPhoneChangeOtp, requestEmailChange, resetPassword, updatePassword, resendSignupConfirmation, requireAuth
    };

    // Resolve Supabase's persisted session and OAuth callback before any page checks auth.
    const ready = init().catch(error => {
        console.error("Supabase initialization failed:", error);
        throw error;
    });

    async function getCurrentUserAfterReady() {
        await ready;
        const { data, error } = await client.auth.getUser();
        if (error && error.name !== "AuthSessionMissingError") throw error;
        if (!data.user) return null;
        let profile = null;
        try { profile = await getProfile(data.user.id); }
        catch (profileError) { console.warn("Could not load profile:", profileError.message); }
        const publicUser = toPublicUser(data.user, profile);
        recordSessionStarted(data.user.id);
        addAdminNavigation(publicUser);
        return publicUser;
    }

    window.Auth.ready = ready;
    window.Auth.getCurrentUser = getCurrentUserAfterReady;
})();
