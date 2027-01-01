/* Shared browser client for the Efham credit wallet APIs.
   All prices, balances and transaction amounts come from the server. */
window.EfhamWallet = (() => {
    "use strict";

    async function authHeader() {
        const client = window.SupabaseClient;
        if (!client?.auth) throw new Error("سجّل الدخول لاستخدام المحفظة.");
        await window.Auth?.ready;
        let session = null;
        const { data } = await client.auth.getSession();
        session = data?.session || null;
        const expiresSoon = !session?.access_token || !session.expires_at || session.expires_at * 1000 <= Date.now() + 60000;
        if (expiresSoon) {
            const refreshed = await client.auth.refreshSession();
            if (refreshed.error || !refreshed.data?.session?.access_token) {
                throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
            }
            session = refreshed.data.session;
        }
        return "Bearer " + session.access_token;
    }

    async function api(path, options = {}) {
        const headers = {
            "Content-Type": "application/json",
            Authorization: await authHeader(),
            ...(options.headers || {})
        };
        const response = await fetch("/api/wallet/" + String(path).replace(/^\/+/, ""), {
            ...options,
            headers,
            body: options.body === undefined ? undefined : (typeof options.body === "string" ? options.body : JSON.stringify(options.body))
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(payload.error || "تعذر إتمام طلب المحفظة.");
            error.status = response.status;
            error.refunded = payload.refunded === true;
            throw error;
        }
        return payload;
    }

    return { api, authHeader };
})();
