/* ==========================================================================
   ParkEase — Centralized API Configuration & HTTP Client
   Switch USE_MOCK_DATA to false and configure BASE_URL when FastAPI is ready.
   ========================================================================== */

(function (global) {
  'use strict';

  const API_CONFIG = {
    USE_MOCK_DATA: true,
    BASE_URL: 'http://127.0.0.1:8000/api/v1',
    TIMEOUT_MS: 10000
  };

  const STORAGE_KEYS = {
    RESERVED_SLOTS: 'parkease_demo_reserved_slots_v1',
    BOOKINGS: 'parkease_demo_bookings_v1',
    PAYMENTS: 'parkease_demo_payments_v1',
    VEHICLES: 'parkease_demo_vehicles_v1',
    SESSION: 'parkease_demo_session_v1',
    USERS: 'parkease_demo_users_v1',
    PREFERENCES: 'parkease_demo_preferences_v1'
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

  function emitStateChange(detail = {}) {
    try {
      if (typeof global.CustomEvent === 'function' && typeof global.dispatchEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('parkease:bookings-changed', { detail }));
      }
    } catch (e) {
      // Ignore in non-DOM test runners
    }
  }

  /**
   * Centralized Fetch wrapper for future FastAPI endpoints.
   * Note: Auth tokens should be handled via HttpOnly cookies or short-lived
   * memory/session tokens once the backend is connected.
   */
  async function apiRequest(endpoint, options = {}) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS)
      : null;

    try {
      const response = await fetch(`${API_CONFIG.BASE_URL}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {})
        },
        signal: controller ? controller.signal : undefined,
        ...options
      });

      if (!response.ok) {
        let errorMessage = `Request failed (${response.status})`;
        try {
          const errBody = await response.json();
          if (errBody && errBody.detail) errorMessage = errBody.detail;
        } catch (e) {
          // Use default HTTP status message
        }
        throw new Error(errorMessage);
      }

      if (response.status === 204) return null;
      return await response.json();
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  global.ParkEaseCoreAPI = {
    API_CONFIG,
    STORAGE_KEYS,
    readStorage,
    writeStorage,
    removeStorage,
    emitStateChange,
    apiRequest
  };
})(window);
