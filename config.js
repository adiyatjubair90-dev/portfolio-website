// ============================================
// Supabase connection (used by the public site and the admin dashboard)
//
// Both values come from Supabase → Project Settings → API.
// The anon / publishable key is DESIGNED to be public: it only allows what
// the Row-Level Security rules in supabase/01_schema.sql permit (public read,
// admin-only writes). NEVER put the service_role / secret key here.
// ============================================
window.PORTFOLIO_CONFIG = {
    supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
    supabaseAnonKey: 'YOUR-ANON-OR-PUBLISHABLE-KEY'
};
