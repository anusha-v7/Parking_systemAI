/* ==========================================================================
   ParkEase — API Facade (Delegates to services/api.js, parkingService.js,
   bookingService.js, and authService.js)
   Maintains compatibility across existing UI modules while keeping services modular.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  const ParkEaseAPI = {
    get config() {
      return getCore().API_CONFIG;
    },

    get STORAGE_KEYS() {
      return getCore().STORAGE_KEYS;
    },

    getAvailabilityStatus(location) {
      return global.ParkingService.getAvailabilityStatus(location);
    },

    getAreas() {
      return global.ParkingService.getAreas();
    },

    getPreferences() {
      const core = getCore();
      return core.readStorage(core.STORAGE_KEYS.PREFERENCES, {
        query: '',
        area: 'all',
        vehicleType: 'all',
        maxPrice: '0',
        availability: 'all',
        sortBy: 'distance',
        view: 'list',
        lastLocationId: ''
      });
    },

    savePreferences(partial) {
      const core = getCore();
      const updated = { ...this.getPreferences(), ...partial };
      core.writeStorage(core.STORAGE_KEYS.PREFERENCES, updated);
      return updated;
    },

    clearPreferences() {
      const core = getCore();
      const defaults = {
        query: '',
        area: 'all',
        vehicleType: 'all',
        maxPrice: '0',
        availability: 'all',
        sortBy: 'distance',
        view: 'list',
        lastLocationId: ''
      };
      core.writeStorage(core.STORAGE_KEYS.PREFERENCES, defaults);
      return defaults;
    },

    getStats() {
      return global.ParkingService.getStats();
    },

    getDashboardMetrics(locationId = 'all') {
      return global.ParkingService.getDashboardMetrics(locationId);
    },

    getLocations(filters = {}) {
      return global.ParkingService.getAllParkingLocations(filters);
    },

    getLocationById(locationId) {
      return global.ParkingService.getParkingLocationById(locationId);
    },

    getAvailableSlots(locationId) {
      return global.ParkingService.getAvailableParkingSlots(locationId);
    },

    getSlotDetails(locationId, slotId) {
      return global.ParkingService.getParkingSlotDetails(locationId, slotId);
    },

    createBooking(payload) {
      return global.BookingService.createBooking(payload);
    },

    cancelBooking(bookingId) {
      return global.BookingService.cancelBooking(bookingId);
    },

    getBookingByReference(bookingRef) {
      return global.BookingService.getBookingByReferenceId(bookingRef);
    },

    getBookings() {
      return global.BookingService.getAllUserBookings();
    },

    getDemoBookings() {
      return global.BookingService.getCachedBookings();
    },

    registerDemoUser(userData) {
      return global.AuthService.register(userData);
    },

    loginDemoUser(credentials) {
      return global.AuthService.login(credentials);
    },

    getDemoSession() {
      return global.AuthService.getCurrentUser();
    },

    logoutDemoUser() {
      return global.AuthService.logout();
    }
  };

  global.ParkEaseAPI = ParkEaseAPI;
})(window);
