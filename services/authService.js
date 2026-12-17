/* ==========================================================================
   ParkEase — Authentication & Profile Service (Supabase Auth)
   Optional authentication: guests can book directly without logging in.
   Authenticated users get persistent profile, saved vehicles, and booking history.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  function mapSupabaseUser(authUser) {
    if (!authUser) return null;
    const meta = authUser.user_metadata || {};
    const fullName =
      (meta.full_name || meta.fullName || (authUser.email ? authUser.email.split('@')[0] : 'Driver')).trim();
    const vehicles = Array.isArray(meta.vehicles) ? meta.vehicles : [];
    const primaryPlate =
      (meta.vehicle_number || (vehicles[0] && vehicles[0].registration_number) || '').toUpperCase();

    return {
      user_id: authUser.id,
      id: authUser.id,
      full_name: fullName,
      fullName,
      email: authUser.email || '',
      phone: meta.phone || '',
      vehicleNumber: primaryPlate,
      vehicles,
      role: 'driver',
      is_demo: false,
      isDemo: false,
      isAuthenticated: true,
      created_at: authUser.created_at || new Date().toISOString()
    };
  }

  const AuthService = {
    async syncSession() {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) return this.getCurrentUser();

      try {
        const { data, error } = await sb.auth.getSession();
        if (error) {
          console.warn('Supabase session check warning:', error.message);
          return null;
        }
        const authUser = data && data.session ? data.session.user : null;
        if (authUser) {
          const mapped = mapSupabaseUser(authUser);
          core.writeStorage(core.STORAGE_KEYS.SESSION, mapped);
          return mapped;
        }
        core.removeStorage(core.STORAGE_KEYS.SESSION);
        return null;
      } catch (err) {
        console.warn('Session sync failed:', err.message);
        return null;
      }
    },

    async register(userData) {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) {
        throw new Error('Supabase client is not initialized.');
      }

      const fullName = String(userData.fullName || '').trim();
      const email = String(userData.email || '').trim().toLowerCase();
      const phone = String(userData.phone || '').trim();
      const plate = String(userData.vehicleNumber || '').trim().toUpperCase();
      const password = String(userData.password || '');

      if (!password || password.length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }

      const initialVehicles = plate
        ? [
            {
              vehicle_id: `veh-${Date.now()}`,
              registration_number: plate,
              vehicle_type: 'Car',
              label: 'Primary Vehicle',
              created_at: new Date().toISOString()
            }
          ]
        : [];

      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            phone,
            vehicle_number: plate,
            vehicles: initialVehicles
          }
        }
      });

      if (error) {
        throw new Error(error.message || 'Unable to register account.');
      }

      const mapped = mapSupabaseUser(data.user);
      if (data.session && mapped) {
        core.writeStorage(core.STORAGE_KEYS.SESSION, mapped);
        core.emitAuthChange({ user: mapped });
        return { ...mapped, requiresEmailConfirmation: false };
      }

      // Email confirmation may be enabled in Supabase project settings
      return {
        ...(mapped || { fullName, email, phone, vehicleNumber: plate }),
        requiresEmailConfirmation: true
      };
    },

    async login(credentials) {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) {
        throw new Error('Supabase client is not initialized.');
      }

      const identifier = String(credentials.identifier || '').trim();
      const password = String(credentials.password || '');

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        throw new Error('Please sign in using your registered email address and password.');
      }

      const { data, error } = await sb.auth.signInWithPassword({
        email: identifier.toLowerCase(),
        password
      });

      if (error) {
        throw new Error(error.message || 'Invalid email or password.');
      }

      const mapped = mapSupabaseUser(data.user);
      core.writeStorage(core.STORAGE_KEYS.SESSION, mapped);
      core.emitAuthChange({ user: mapped });
      return mapped;
    },

    async logout() {
      const core = getCore();
      const sb = core.getSupabase();
      if (sb) {
        try {
          await sb.auth.signOut();
        } catch (err) {
          console.warn('Supabase signOut warning:', err.message);
        }
      }
      core.removeStorage(core.STORAGE_KEYS.SESSION);
      core.emitAuthChange({ user: null });
    },

    getCurrentUser() {
      const core = getCore();
      const cached = core.readStorage(core.STORAGE_KEYS.SESSION, null);
      // Only treat real authenticated sessions as signed-in users
      if (cached && cached.isAuthenticated && cached.user_id) {
        return cached;
      }
      return null;
    },

    getUserVehicles(userId) {
      const user = this.getCurrentUser();
      if (!user) return [];
      if (userId && user.user_id !== userId) return [];
      const list = Array.isArray(user.vehicles) ? [...user.vehicles] : [];
      if (!list.length && user.vehicleNumber) {
        list.push({
          vehicle_id: 'veh-primary',
          user_id: user.user_id,
          registration_number: user.vehicleNumber,
          vehicle_type: 'Car',
          label: 'Primary Vehicle',
          created_at: user.created_at
        });
      }
      return list;
    },

    async addUserVehicle(vehicleData) {
      const core = getCore();
      const sb = core.getSupabase();
      const user = await this.syncSession();
      if (!user || !sb) {
        throw new Error('Sign in to save a vehicle to your profile.');
      }

      const plate = String(vehicleData.registration_number || '').trim().toUpperCase();
      const existing = this.getUserVehicles(user.user_id);
      if (existing.some((v) => v.registration_number === plate)) {
        throw new Error(`Vehicle ${plate} is already saved on your profile.`);
      }

      const record = {
        vehicle_id: `veh-${Date.now()}`,
        user_id: user.user_id,
        registration_number: plate,
        vehicle_type: vehicleData.vehicle_type || 'Car',
        label: (vehicleData.label || '').trim() || `${vehicleData.vehicle_type || 'Car'}`,
        created_at: new Date().toISOString()
      };

      const updatedVehicles = [record, ...existing].slice(0, 20);
      const { data, error } = await sb.auth.updateUser({
        data: {
          vehicle_number: user.vehicleNumber || plate,
          vehicles: updatedVehicles
        }
      });

      if (error) {
        throw new Error(error.message || 'Could not save vehicle to your account.');
      }

      const mapped = mapSupabaseUser(data.user);
      core.writeStorage(core.STORAGE_KEYS.SESSION, mapped);
      return record;
    }
  };

  global.AuthService = AuthService;
})(window);
