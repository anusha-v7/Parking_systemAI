/* ==========================================================================
   ParkEase — Supabase Client Configuration
   Uses Supabase Project URL and Publishable API Key (safe for browser use).
   Never place service_role or secret keys in frontend code.
   ========================================================================== */

(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://kgszvnkflhswhuwtthjy.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_uV1O0IEQAO1y5EfYn5lLVg_XyVnov4_';

  function initSupabaseClient() {
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      console.error('ParkEase: @supabase/supabase-js SDK is not loaded.');
      return null;
    }

    if (!global.supabaseClient) {
      global.supabaseClient = global.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );
    }

    return global.supabaseClient;
  }

  async function testSupabaseConnection() {
    const client = initSupabaseClient();
    if (!client) return { ok: false, error: 'Supabase SDK unavailable' };

    try {
      const { data, error } = await client
        .from('locations')
        .select('id, name, city, available_slots, price_per_hour')
        .limit(5);

      if (error) {
        console.warn('ParkEase Supabase locations check:', error.message);
        return { ok: false, error: error.message };
      }

      return { ok: true, count: Array.isArray(data) ? data.length : 0 };
    } catch (err) {
      console.warn('ParkEase Supabase connection check error:', err.message);
      return { ok: false, error: err.message };
    }
  }

  initSupabaseClient();

  global.ParkEaseSupabase = {
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    getClient: initSupabaseClient,
    testConnection: testSupabaseConnection
  };
})(window);
