/* Efham credit wallet page. Balances, prices and transactions are always
   rendered from server responses; the browser never sends credit amounts. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const ADMIN_EMAILS = new Set(["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"]);
    let prices = {};
    let adminMode = false;
    let accountHasUnlimitedCredits = false;

    const KIND_LABELS = {
        daily_reward: "منحة سابقة",
        weekly_reward: "منحة أسبوعية",
        debit: "خصم عملية",
        refund: "استرداد",
        recharge: "شحن رصيد"
    };
    const STATUS_LABELS = {
        completed: "مكتمل",
        pending: "قيد المراجعة",
        failed: "فشل",
        rejected: "مرفوض",
        expired: "منتهي الصلاحية"
    };
    const FEATURE_FALLBACK = {
        ai_tutor: "المساعد الذكي",
        ai_exams: "الاختبارات الذكية",
        question_generator: "مولّد الأسئلة",
        pdf_summaries: "ملخصات PDF",
        pdf_processing: "معالجة PDF",
        recharge: "شحن رصيد",
        other: "عملية أخرى"
    };

    function featureLabel(key) {
        return prices[key]?.label_ar || FEATURE_FALLBACK[key] || String(key || "عملية");
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[c]));
    }

    function formatDate(value) {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        return date.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
    }

    function formatCountdown(value) {
        if (!value) return "—";
        const target = new Date(value).getTime();
        if (Number.isNaN(target)) return "—";
        const diff = Math.max(0, target - Date.now());
        const hours = Math.floor(diff / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        if (hours >= 24) return "بعد " + Math.floor(hours / 24) + " يوم تقريبًا";
        if (hours > 0) return "بعد " + hours + " ساعة و" + minutes + " دقيقة";
        if (minutes > 0) return "بعد " + minutes + " دقيقة";
        return "خلال دقائق";
    }

    function signedAmount(row) {
        if (row.kind === "debit") return "−" + Number(row.amount || 0);
        return "+" + Number(row.amount || 0);
    }

    function renderBalance(wallet) {
        const unlimited = accountHasUnlimitedCredits || wallet.unlimited_credits === true;
        $("walletBalance").textContent = unlimited ? "∞" : Number(wallet.balance || 0);
        $("walletSplit").hidden = unlimited;
        ["walletWeeklyStat", "walletTrialStat", "walletNextStat"].forEach(id => {
            const card = $(id);
            if (card) card.hidden = unlimited;
        });
        $("walletSplit").textContent = "مجاني: " + Number(wallet.free_credits || 0) + " · مدفوع: " + Number(wallet.paid_credits || 0);
        $("walletDaily").textContent = Number(wallet.weekly_allowance ?? 50);
        $("walletCap").textContent = "بدون حد";
        $("walletFreeRoom").textContent = "∞";
        $("walletNext").textContent = formatCountdown(wallet.next_refresh_at);
        $("walletLast").textContent = wallet.trial_active
            ? "التجربة المجانية تنتهي: " + formatDate(wallet.trial_ends_at)
            : "المنحة الأسبوعية القادمة: " + formatDate(wallet.next_refresh_at);
        const trial = $("walletTrial");
        if (trial) trial.textContent = wallet.trial_active
            ? "تجربة مجانية نشطة"
            : "انتهت التجربة المجانية";
    }

    function renderSpending(breakdown) {
        const entries = Object.entries(breakdown || {}).sort((a, b) => b[1] - a[1]);
        if (!entries.length) {
            $("walletSpending").innerHTML = '<p class="wallet-muted">لا يوجد إنفاق بعد.</p>';
            return;
        }
        $("walletSpending").innerHTML = entries.map(([key, amount]) =>
            '<div class="wallet-spending-row"><span>' + escapeHtml(featureLabel(key)) +
            '</span><strong>' + Number(amount || 0) + ' رصيد</strong></div>'
        ).join("");
    }

    function renderTransactions(rows) {
        if (!rows?.length) {
            $("walletTransactions").innerHTML = '<p class="wallet-muted">لا توجد معاملات بعد.</p>';
            return;
        }
        const body = rows.map(row =>
            "<tr><td class=\"num\">" + formatDate(row.created_at) + "</td>" +
            "<td>" + escapeHtml(KIND_LABELS[row.kind] || row.kind) + "</td>" +
            "<td>" + escapeHtml(featureLabel(row.feature_key)) + "</td>" +
            "<td class=\"num\">" + escapeHtml(signedAmount(row)) + "</td>" +
            "<td><span class=\"wallet-pill " + escapeHtml(row.status) + "\">" + escapeHtml(STATUS_LABELS[row.status] || row.status) + "</span></td>" +
            "<td>" + escapeHtml(row.description || "—") + "</td></tr>"
        ).join("");
        $("walletTransactions").innerHTML =
            '<table class="wallet-table"><thead><tr><th>التاريخ</th><th>النوع</th><th>الميزة</th><th>الرصيد</th><th>الحالة</th><th>التفاصيل</th></tr></thead><tbody>' +
            body + "</tbody></table>";
    }

    function renderRequests(rows) {
        if (!rows?.length) {
            $("walletRequests").innerHTML = '<p class="wallet-muted">لا توجد طلبات سابقة.</p>';
            return;
        }
        $("walletRequests").innerHTML = rows.map(row => {
            const custom = row.package_id === "custom";
            const label = custom ? "طلب رصيد مخصص" : escapeHtml(row.package_id);
            const price = custom ? "دون دفع إلكتروني" : Number(row.price_egp || 0).toFixed(2) + " ج.م";
            return "<div class=\"wallet-spending-row\"><span>" + label + " · " + Number(row.credits || 0) +
                " رصيد (" + price + ")</span>" +
                "<span class=\"wallet-pill " + escapeHtml(row.status) + "\">" +
                escapeHtml(STATUS_LABELS[row.status] || row.status) + "</span></div>";
        }).join("");
    }

    function renderPackages(packages) {
        if (!packages?.length) {
            $("walletPackages").innerHTML = '<p class="wallet-muted">لا توجد باقات متاحة حاليًا.</p>';
            return;
        }
        $("walletPackages").innerHTML = packages.map(pkg =>
            '<div class="wallet-package"><h4>' + escapeHtml(pkg.label_ar) + '</h4>' +
            '<div class="credits">' + Number(pkg.credits || 0) + ' رصيد</div>' +
            '<div class="price">' + Number(pkg.price_egp || 0).toFixed(2) + ' ج.م</div>' +
            '<button type="button" data-package="' + escapeHtml(pkg.package_id) + '">طلب شحن</button></div>'
        ).join("");
        $("walletPackages").querySelectorAll("button[data-package]").forEach(button => {
            button.addEventListener("click", () => requestRecharge(button.dataset.package, button));
        });
    }

    function renderAdmin(config) {
        adminMode = true;
        $("walletAdmin").classList.add("open");
        const priceBox = $("walletFeaturePrices");
        priceBox.innerHTML = Object.entries(config.prices || {}).map(([key, row]) =>
            '<label class="wallet-muted" style="display:grid;gap:6px;margin-bottom:10px">' + escapeHtml(row.label_ar || key) +
            '<input class="wallet-input" type="number" min="0" max="1000" data-price="' + escapeHtml(key) + '" value="' + Number(row.credits || 0) + '"></label>'
        ).join("");
        const pdf = config.pdf_pricing || {};
        $("walletPdfPricing").innerHTML = [
            ["base_credits", "أساس المعالجة"], ["size_step_mb", "خطوة الحجم (م.ب)"],
            ["size_credits_per_step", "رصيد لكل خطوة حجم"], ["pages_step", "خطوة الصفحات"],
            ["pages_credits_per_step", "رصيد لكل خطوة صفحات"], ["text_step_chars", "خطوة الأحرف"],
            ["text_credits_per_step", "رصيد لكل خطوة أحرف"], ["ocr_surcharge", "إضافة OCR"],
            ["ai_analysis_surcharge", "إضافة تحليل ذكي"], ["max_credits", "الحد الأقصى"]
        ].map(([key, label]) =>
            '<label class="wallet-muted" style="display:grid;gap:6px;margin-bottom:10px">' + label +
            '<input class="wallet-input" type="number" step="any" data-pdf="' + key + '" value="' + Number(pdf[key] ?? 0) + '"></label>'
        ).join("");
        renderPending(config.pending_requests || []);
    }

    function renderPending(rows) {
        if (!rows.length) {
            $("walletPendingRequests").innerHTML = '<p class="wallet-muted">لا توجد طلبات معلّقة.</p>';
            return;
        }
        $("walletPendingRequests").innerHTML = rows.map(row => {
            const custom = row.package_id === "custom";
            const label = custom ? "طلب رصيد مخصص" : escapeHtml(row.package_id);
            const price = custom ? "دون دفع إلكتروني" : Number(row.price_egp || 0).toFixed(2) + " ج.م";
            return '<div class="wallet-spending-row" data-request="' + escapeHtml(row.id) + '"><span>' + label +
                " · " + Number(row.credits || 0) + " رصيد · " + price + " · " + formatDate(row.created_at) +
                '</span><span><button type="button" data-approve="1" style="border:0;border-radius:8px;padding:7px 11px;background:#2ea05a;color:#fff;cursor:pointer">اعتماد</button> ' +
                '<button type="button" data-approve="0" style="border:0;border-radius:8px;padding:7px 11px;background:#a83242;color:#fff;cursor:pointer">رفض</button></span></div>';
        }).join("");
        $("walletPendingRequests").querySelectorAll("button[data-approve]").forEach(button => {
            button.addEventListener("click", () => resolveRecharge(button.closest("[data-request]").dataset.request, button.dataset.approve === "1"));
        });
    }

    async function loadWallet() {
        const data = await window.EfhamWallet.api("summary");
        prices = data.prices || {};
        renderBalance(data.wallet);
        renderSpending(data.spending_breakdown);
        renderTransactions(data.transactions);
        renderRequests(data.recharge_requests);
        renderPackages(data.packages);
        return data;
    }

    async function loadAdmin() {
        try {
            const config = await window.EfhamWallet.api("admin", {
                method: "POST", body: { action: "get_config" }
            });
            renderAdmin(config);
        } catch (error) {
            if (error.status !== 403) console.warn("Admin wallet config unavailable:", error.message);
        }
    }

    async function requestRecharge(packageId, button) {
        button.disabled = true;
        try {
            await window.EfhamWallet.api("recharge", { method: "POST", body: { package_id: packageId } });
            await loadWallet();
            window.alert("تم تسجيل طلب الشحن. يُضاف الرصيد بعد مراجعة الإدارة.");
        } catch (error) {
            window.alert(error.message || "تعذر تسجيل طلب الشحن.");
        } finally {
            button.disabled = false;
        }
    }

    async function requestCustomBalance() {
        const input = $("customWalletCredits");
        const button = $("walletCustomRequest");
        const message = $("walletCustomMessage");
        const credits = Number(input.value);
        if (!Number.isInteger(credits) || credits < 1 || credits > 5000) {
            message.textContent = "أدخل عددًا صحيحًا من 1 إلى 5000 رصيد.";
            return;
        }
        button.disabled = true;
        message.textContent = "جارٍ إرسال الطلب...";
        try {
            await window.EfhamWallet.api("custom-recharge", { method: "POST", body: { credits } });
            input.value = "";
            message.textContent = "تم إرسال طلبك. لا يوجد دفع إلكتروني حاليًا، وستراجعه الإدارة قبل إضافة الرصيد.";
            await loadWallet();
        } catch (error) {
            message.textContent = error.message || "تعذر إرسال الطلب.";
        } finally {
            button.disabled = false;
        }
    }

    async function resolveRecharge(requestId, approve) {
        try {
            await window.EfhamWallet.api("admin", {
                method: "POST", body: { action: "resolve_recharge", request_id: requestId, approve }
            });
            await Promise.all([loadWallet(), loadAdmin()]);
        } catch (error) {
            window.alert(error.message || "تعذر تنفيذ القرار.");
        }
    }

    async function savePrices() {
        const pricesPayload = {};
        $("walletFeaturePrices").querySelectorAll("input[data-price]").forEach(input => {
            pricesPayload[input.dataset.price] = Number(input.value);
        });
        const pdfPayload = {};
        $("walletPdfPricing").querySelectorAll("input[data-pdf]").forEach(input => {
            pdfPayload[input.dataset.pdf] = Number(input.value);
        });
        try {
            await window.EfhamWallet.api("admin", {
                method: "POST", body: { action: "set_prices", prices: pricesPayload }
            });
            await window.EfhamWallet.api("admin", {
                method: "POST", body: { action: "set_pdf_pricing", pdf_pricing: pdfPayload }
            });
            await loadWallet();
            window.alert("تم حفظ الأسعار.");
        } catch (error) {
            window.alert(error.message || "تعذر حفظ الأسعار.");
        }
    }

    function showError(message) {
        const box = $("walletMessage");
        box.textContent = message;
        box.hidden = false;
    }

    async function initialize() {
        try {
            await window.Auth.ready;
            const user = await window.Auth.getCurrentUser();
            if (!user) { window.location.href = "./login"; return; }
            $("userAvatar").textContent = (user.name || "ط").charAt(0);
            accountHasUnlimitedCredits = String(user.email || "").trim().toLowerCase() === "yoyo.mohammed.zakarea@gmail.com";
            await loadWallet();
            if (ADMIN_EMAILS.has(String(user.email || "").trim().toLowerCase())) await loadAdmin();
            $("logoutButton").addEventListener("click", () => window.Auth.logout());
            $("menuButton").addEventListener("click", () => $("sidebar").classList.toggle("open"));
            $("walletRefresh").addEventListener("click", () => loadWallet().catch(error => showError(error.message)));
            $("walletCustomRequest").addEventListener("click", requestCustomBalance);
            $("walletSavePrices").addEventListener("click", savePrices);
        } catch (error) {
            showError(error.message || "تعذر تحميل المحفظة.");
        }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
    else initialize();
})();
