// ============================================
// Supabase connection (used by the public site and the admin dashboard)
//
// Both values come from Supabase → Project Settings → API.
// The anon / publishable key is DESIGNED to be public: it only allows what
// the Row-Level Security rules in supabase/01_schema.sql permit (public read,
// admin-only writes). NEVER put the service_role / secret key here.
// ============================================
window.PORTFOLIO_CONFIG = {
    supabaseUrl: 'https://jzryimvfkeqvsswlcrlx.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp6cnlpbXZma2VxdnNzd2xjcmx4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTE0MDcsImV4cCI6MjExMTM4NzQwN30.Vu6hI2GTUixi-v-QhVghT9EnoMjbk7kjMCCvFKlM7P4'   // the "anon public" key
};
