/* ==========================================================================
   ParkEase — Centralized API Configuration & Storage Utilities
   Configured for live Supabase persistence with optional guest/auth flows.
   ========================================================================== */

(function (global) {
  'use strict';

  const API_CONFIG = {
    USE_MOCK_DATA: false,
    USE_SUPABASE: true,
    TIMEOUT_MS: 10000
  };

  const STORAGE_KEYS = {
    RESERVED_SLOTS: 'parkease_demo_reserved_slots_v1',
    BOOKINGS: 'parkease_demo_bookings_v1',
    PAYMENTS: 'parkease_demo_payments_v1',
    VEHICLES: 'parkease_demo_vehicles_v1',
    SESSION: 'parkease_demo_session_v1',
    USERS: 'parkease_demo_users_v1',
    PREFERENCES: 'parkease_demo_preferences_v1',
    GUEST_ID: 'parkease_guest_id_v1'
  };

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function removeStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      // Ignore
    }
  }

  function generateGuestId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `guest_${global.crypto.randomUUID()}`;
    }
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      global.crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `guest_${hex}`;
    }
    return `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
  }

  /**
   * Returns a persistent, high-entropy browser guest ID (e.g. guest_<uuid>)
   * so guest bookings remain scoped to this browser without forcing login.
   */
  function getGuestId() {
    let existing = readStorage(STORAGE_KEYS.GUEST_ID, '');
    if (typeof existing === 'string' && existing.startsWith('guest_') && existing.length >= 20) {
      return existing;
    }
    existing = generateGuestId();
    writeStorage(STORAGE_KEYS.GUEST_ID, existing);
    return existing;
  }

  function getSupabase() {
    if (global.ParkEaseSupabase && typeof global.ParkEaseSupabase.getClient === 'function') {
      return global.ParkEaseSupabase.getClient();
    }
    return global.supabaseClient || null;
  }

  function formatSupabaseError(error, fallbackMessage) {
    if (!error) return fallbackMessage || 'Database request failed.';
    const msg = String(error.message || '');
    const code = String(error.code || '');

    if (code === '23P01' || /overlap|already has an active reservation/i.test(msg)) {
      return msg || 'This parking slot already has an active reservation overlapping your selected time window.';
    }
    if (code === '23505') {
      return 'A duplicate booking reference occurred. Please submit again.';
    }
    if (code === '42501' || /row-level security/i.test(msg)) {
      return 'Database permission denied by Row Level Security policy. Ensure the required Supabase RLS policies SQL has been executed.';
    }
    if (code === 'PGRST202' || /could not find the function/i.test(msg)) {
      return 'Required Supabase database function is not installed yet. Run the provided SQL setup script in Supabase SQL Editor.';
    }
    return msg || fallbackMessage || 'Unexpected database error.';
  }

  function emitStateChange(detail = {}) {
    try {
      if (typeof global.CustomEvent === 'function' && typeof global.dispatchEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('parkease:bookings-changed', { detail }));
      }
    } catch (e) {
      // Ignore in non-DOM test runners
    }
  }

  function emitAuthChange(detail = {}) {
    try {
      if (typeof global.CustomEvent === 'function' && typeof global.dispatchEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('parkease:auth-changed', { detail }));
      }
    } catch (e) {
      // Ignore in non-DOM test runners
    }
  }

  global.ParkEaseCoreAPI = {
    API_CONFIG,
    STORAGE_KEYS,
    readStorage,
    writeStorage,
    removeStorage,
    getGuestId,
    getSupabase,
    formatSupabaseError,
    emitStateChange,
    emitAuthChange
  };
})(window);
