/* ==========================================================================
   ParkEase — Authentication & Profile Service
   Mock frontend auth only. Never stores plaintext passwords or secrets.
   Ready to connect to FastAPI /auth/* endpoints with JWT or session cookies.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  const AuthService = {
    async register(userData) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify(userData)
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 400));

      const users = core.readStorage(core.STORAGE_KEYS.USERS, [...global.ParkEaseData.USERS]);
      const userId = `usr-demo-${Date.now()}`;
      const plate = String(userData.vehicleNumber || '').trim().toUpperCase();

      // Store strictly non-sensitive profile fields (no passwords stored)
      const sessionUser = {
        user_id: userId,
        id: userId,
        full_name: userData.fullName.trim(),
        fullName: userData.fullName.trim(),
        email: userData.email.trim(),
        phone: userData.phone.trim(),
        vehicleNumber: plate,
        role: 'driver',
        is_demo: true,
        isDemo: true,
        created_at: new Date().toISOString()
      };

      users.push(sessionUser);
      core.writeStorage(core.STORAGE_KEYS.USERS, users);
      core.writeStorage(core.STORAGE_KEYS.SESSION, sessionUser);

      // Register initial vehicle record
      if (plate) {
        const vehicles = core.readStorage(core.STORAGE_KEYS.VEHICLES, [...global.ParkEaseData.VEHICLES]);
        vehicles.unshift({
          vehicle_id: `veh-${Date.now()}`,
          user_id: userId,
          registration_number: plate,
          vehicle_type: 'Car',
          label: 'Primary Vehicle',
          created_at: new Date().toISOString()
        });
        core.writeStorage(core.STORAGE_KEYS.VEHICLES, vehicles.slice(0, 30));
      }

      return sessionUser;
    },

    async login(credentials) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify(credentials)
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 350));

      const users = core.readStorage(core.STORAGE_KEYS.USERS, [...global.ParkEaseData.USERS]);
      const identifier = String(credentials.identifier || '').trim().toLowerCase();
      const matched = users.find(
        (u) => u.email.toLowerCase() === identifier || u.phone.toLowerCase() === identifier
      );

      const sessionUser = matched || {
        user_id: 'usr-demo-guest',
        id: 'usr-demo-guest',
        full_name: identifier.includes('@') ? identifier.split('@')[0] : 'Demo Driver',
        fullName: identifier.includes('@') ? identifier.split('@')[0] : 'Demo Driver',
        email: identifier.includes('@') ? identifier : 'demo.driver@parkease.local',
        phone: identifier.includes('@') ? '+1 555-0192' : identifier,
        vehicleNumber: 'DEMO-4082',
        role: 'driver',
        is_demo: true,
        isDemo: true,
        created_at: new Date().toISOString()
      };

      core.writeStorage(core.STORAGE_KEYS.SESSION, sessionUser);
      return sessionUser;
    },

    logout() {
      const core = getCore();
      core.removeStorage(core.STORAGE_KEYS.SESSION);
    },

    getCurrentUser() {
      const core = getCore();
      return core.readStorage(core.STORAGE_KEYS.SESSION, null);
    },

    getUserVehicles(userId) {
      const core = getCore();
      const vehicles = core.readStorage(core.STORAGE_KEYS.VEHICLES, [...global.ParkEaseData.VEHICLES]);
      if (!userId) return vehicles;
      return vehicles.filter((v) => v.user_id === userId);
    },

    addUserVehicle(vehicleData) {
      const core = getCore();
      const user = this.getCurrentUser();
      if (!user) throw new Error('Sign in to save a vehicle to your demonstration profile.');

      const plate = String(vehicleData.registration_number || '').trim().toUpperCase();
      const vehicles = core.readStorage(core.STORAGE_KEYS.VEHICLES, [...global.ParkEaseData.VEHICLES]);
      const exists = vehicles.some(
        (v) => v.user_id === (user.user_id || user.id) && v.registration_number === plate
      );
      if (exists) {
        throw new Error(`Vehicle ${plate} is already saved on your profile.`);
      }

      const record = {
        vehicle_id: `veh-${Date.now()}`,
        user_id: user.user_id || user.id,
        registration_number: plate,
        vehicle_type: vehicleData.vehicle_type || 'Car',
        label: (vehicleData.label || '').trim() || `${vehicleData.vehicle_type || 'Car'}`,
        created_at: new Date().toISOString()
      };
      vehicles.unshift(record);
      core.writeStorage(core.STORAGE_KEYS.VEHICLES, vehicles.slice(0, 30));

      // Update default plate on session user if missing
      const updatedUser = { ...user, vehicleNumber: user.vehicleNumber || plate };
      core.writeStorage(core.STORAGE_KEYS.SESSION, updatedUser);
      return record;
    }
  };

  global.AuthService = AuthService;
})(window);
