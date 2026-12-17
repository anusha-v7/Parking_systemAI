/* ==========================================================================
   ParkEase — Parking Service
   Handles parking locations, slots, areas, and dashboard capacity metrics.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  function hydrateLocationWithLocalBookings(rawLocation) {
    const core = getCore();
    const reservedMap = core.readStorage(core.STORAGE_KEYS.RESERVED_SLOTS, {});

    const slots = rawLocation.slots.map((slot) => {
      if (reservedMap[slot.id]) {
        return { ...slot, status: 'reserved' };
      }
      return { ...slot };
    });

    const totalSlots = slots.length;
    const availableSlots = slots.filter((s) => s.status === 'available').length;
    const occupiedSlots = slots.filter((s) => s.status === 'occupied').length;
    const reservedSlots = slots.filter((s) => s.status === 'reserved').length;
    const occupancyRate = totalSlots > 0 ? Math.round(((totalSlots - availableSlots) / totalSlots) * 100) : 0;
    const availabilityPercent = totalSlots > 0 ? Math.round((availableSlots / totalSlots) * 100) : 0;

    return {
      ...rawLocation,
      slots,
      totalSlots,
      availableSlots,
      occupiedSlots,
      reservedSlots,
      occupancyRate,
      availabilityPercent
    };
  }

  function getAvailabilityStatus(location) {
    if (!location.isOpen || location.availableSlots === 0) {
      return { key: 'full', label: location.isOpen ? 'Full' : 'Closed', cssClass: 'full' };
    }
    const ratio = location.availableSlots / location.totalSlots;
    if (ratio <= 0.25) {
      return { key: 'limited', label: 'Limited Spots', cssClass: 'limited' };
    }
    return { key: 'available', label: 'Available', cssClass: 'available' };
  }

  const ParkingService = {
    getAvailabilityStatus,

    getAreas() {
      const zones = global.ParkEaseData.PARKING_LOCATIONS.map((l) => l.zone);
      return [...new Set(zones)];
    },

    async getAllParkingLocations(filters = {}) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        const params = new URLSearchParams(filters);
        return core.apiRequest(`/parking-locations?${params.toString()}`);
      }

      let list = global.ParkEaseData.PARKING_LOCATIONS.map(hydrateLocationWithLocalBookings);

      if (filters.query && filters.query.trim()) {
        const q = filters.query.trim().toLowerCase();
        list = list.filter(
          (loc) =>
            loc.name.toLowerCase().includes(q) ||
            loc.address.toLowerCase().includes(q) ||
            loc.zone.toLowerCase().includes(q) ||
            loc.facilityType.toLowerCase().includes(q)
        );
      }

      if (filters.area && filters.area !== 'all') {
        list = list.filter((loc) => loc.zone === filters.area);
      }

      if (filters.vehicleType && filters.vehicleType !== 'all') {
        list = list.filter((loc) => loc.vehicleTypes.includes(filters.vehicleType));
      }

      if (filters.maxPrice && Number(filters.maxPrice) > 0) {
        const max = Number(filters.maxPrice);
        list = list.filter((loc) => loc.pricePerHour <= max);
      }

      if (filters.availability && filters.availability !== 'all') {
        if (filters.availability === 'available') {
          list = list.filter((loc) => loc.isOpen && loc.availableSlots > 0);
        } else if (filters.availability === 'plenty') {
          list = list.filter((loc) => loc.isOpen && loc.availableSlots / loc.totalSlots > 0.25);
        }
      }

      if (filters.sortBy) {
        switch (filters.sortBy) {
          case 'distance':
            list.sort((a, b) => a.distanceKm - b.distanceKm);
            break;
          case 'price-asc':
            list.sort((a, b) => a.pricePerHour - b.pricePerHour);
            break;
          case 'price-desc':
            list.sort((a, b) => b.pricePerHour - a.pricePerHour);
            break;
          case 'availability':
            list.sort((a, b) => b.availableSlots - a.availableSlots);
            break;
          default:
            break;
        }
      }

      return list;
    },

    async getParkingLocationById(locationId) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(`/parking-locations/${encodeURIComponent(locationId)}`);
      }

      const found = global.ParkEaseData.PARKING_LOCATIONS.find((l) => l.id === locationId);
      if (!found) {
        return null;
      }
      return hydrateLocationWithLocalBookings(found);
    },

    async getAvailableParkingSlots(locationId) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(`/parking-locations/${encodeURIComponent(locationId)}/slots?status=available`);
      }

      const loc = await this.getParkingLocationById(locationId);
      if (!loc) return [];
      return loc.slots.filter((s) => s.status === 'available');
    },

    async getParkingSlotDetails(locationId, slotId) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(
          `/parking-locations/${encodeURIComponent(locationId)}/slots/${encodeURIComponent(slotId)}`
        );
      }

      const loc = await this.getParkingLocationById(locationId);
      if (!loc) return null;
      return loc.slots.find((s) => s.id === slotId || s.code === slotId) || null;
    },

    async getStats() {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest('/stats');
      }
      const bookedCount = Object.keys(core.readStorage(core.STORAGE_KEYS.RESERVED_SLOTS, {})).length;
      return {
        totalLocations: global.ParkEaseData.DEMO_STATS.total_locations,
        totalSpaces: global.ParkEaseData.DEMO_STATS.total_spaces,
        availableSpaces: Math.max(0, global.ParkEaseData.DEMO_STATS.available_spaces - bookedCount),
        registeredUsers: global.ParkEaseData.DEMO_STATS.registered_users,
        isDemo: true
      };
    },

    async getDashboardMetrics(locationId = 'all') {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(`/dashboard?location_id=${encodeURIComponent(locationId)}`);
      }

      const allLocations = global.ParkEaseData.PARKING_LOCATIONS.map(hydrateLocationWithLocalBookings);
      const scoped =
        locationId && locationId !== 'all'
          ? allLocations.filter((l) => l.id === locationId)
          : allLocations;

      const totalSlots = scoped.reduce((sum, l) => sum + l.totalSlots, 0);
      const availableSlots = scoped.reduce((sum, l) => sum + l.availableSlots, 0);
      const occupiedSlots = scoped.reduce((sum, l) => sum + l.occupiedSlots, 0);
      const reservedSlots = scoped.reduce((sum, l) => sum + l.reservedSlots, 0);
      const availabilityPercent = totalSlots > 0 ? Math.round((availableSlots / totalSlots) * 100) : 0;

      const bookings = core.readStorage(core.STORAGE_KEYS.BOOKINGS, []);
      const activeBookings = bookings.filter((b) => {
        const isActive = (b.booking_status || b.status) !== 'Cancelled';
        if (!isActive) return false;
        const locId = b.location_id || b.locationId;
        return locationId === 'all' ? true : locId === locationId;
      });

      return {
        totalLocations: scoped.length,
        totalSlots,
        availableSlots,
        occupiedSlots,
        reservedSlots,
        availabilityPercent,
        activeBookingsCount: activeBookings.length,
        totalBookingsCount: bookings.length,
        facilities: allLocations
      };
    }
  };

  global.ParkingService = ParkingService;
})(window);
