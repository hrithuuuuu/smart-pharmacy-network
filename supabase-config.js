// ============================================================
// NPIN — Supabase Configuration
// ============================================================

const SUPABASE_URL  = 'https://wkvxtsxwnlgdgzeuvnhx.supabase.co';
const SUPABASE_ANON = 'sb_publishable_OjlQwTTw7RjjdC3F-IKlkg_KMvDuV5x';

// Initialize Supabase client synchronously so that pharmacy-portal.js 
// can access it immediately on DOMContentLoaded.
if (typeof window !== 'undefined' && window.supabase && !window.supabase.isClient) {
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  client.isClient = true;
  // Overwrite the global CDN object (`{ createClient: ƒ }`) with the active DB Client instance
  window.supabase = client;
  console.log('✅ Supabase connected:', SUPABASE_URL);
}
