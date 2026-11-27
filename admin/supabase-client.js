// ============================================
// Shared Supabase client for the admin pages.
// Real protection lives in the database (Row-Level Security); these checks
// only decide what the browser shows.
// ============================================
(function () {
    'use strict';
    const config = window.PORTFOLIO_CONFIG || {};

    if (!window.supabase || !config.supabaseUrl || /YOUR-/.test(config.supabaseUrl + config.supabaseAnonKey)) {
        document.addEventListener('DOMContentLoaded', () => {
            document.body.replaceChildren(Object.assign(document.createElement('p'), {
                textContent: 'Admin is not configured yet: set supabaseUrl and supabaseAnonKey in js/config.js.',
                style: 'padding:2rem;font-family:sans-serif;color:#b91c1c'
            }));
        });
        throw new Error('Supabase is not configured (js/config.js) or the client library failed to load.');
    }

    const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    // Asks the database whether the signed-in user is in the admins table.
    async function isAdmin() {
        const { data, error } = await client.rpc('is_admin');
        if (error) throw error;
        return data === true;
    }

    window.AdminAuth = { client, isAdmin };
})();
