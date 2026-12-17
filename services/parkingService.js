/* ==========================================================================
   ParkEase — Parking Service (Supabase + Facility Layout Hydration)
   Reads public locations from Supabase `locations` table (when seeded) and
   overlays live active slot reservations from Supabase `bookings`.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function buildFallbackLocationFromDbRow(row) {
    const slugId = `loc-db-${row.id}`;
    const totalCount = Math.max(Number(row.available_slots) || 12, 12);
    const half = Math.ceil(totalCount / 2);
    const zoneName = `${row.city || 'Bengaluru'} — Zone A`;
    const price = Number(row.price_per_hour) || 3.0;
    const slots = [];

    for (let i = 1; i <= totalCount; i++) {
      const code = `${i <= half ? 'A' : 'B'}${String(i <= half ? i : i - half).padStart(2, '0')}`;
      slots.push({
        id: `${slugId}-${code}`,
        slot_id: `${slugId}-${code}`,
        location_id: slugId,
        code,
        slot_code: code,
        zone: zoneName,
        level: 'L1',
        status: 'available',
        vehicleType: i % 5 === 0 ? 'EV' : 'Car',
        vehicle_type: i % 5 === 0 ? 'EV' : 'Car',
        pricePerHour: price,
        covered: true
      });
    }

    return {
      id: slugId,
      dbLocationId: row.id,
      name: row.name,
      facilityType: 'Public Parking Facility',
      zone: `${row.city || 'Bengaluru'}`,
      address: row.address,
      city: row.city || 'Bengaluru',
      distanceKm: 1.5,
      lat: Number(row.latitude) || 12.9716,
      lng: Number(row.longitude) || 77.5946,
      pricePerHour: price,
      dailyMax: Number((price * 5).toFixed(2)),
      openTime: '00:00',
      closeTime: '23:59',
      is24Hours: true,
      isOpen: true,
      vehicleTypes: ['Car', 'SUV', 'EV', 'Motorcycle'],
      amenities: ['24/7 CCTV', 'Automated Gate', 'Covered Bays'],
      image: 'assets/images/parking-building-2.jpg',
      gallery: ['assets/images/parking-building-2.jpg'],
      description: `Public parking facility at ${row.address}.`,
      slots,
      total_capacity: slots.length
    };
  }

  function mergeDbLocationsWithTemplates(dbRows) {
    const templates = global.ParkEaseData.PARKING_LOCATIONS || [];
    if (!Array.isArray(dbRows) || !dbRows.length) {
      return templates.map((loc) => ({ ...loc, source: 'catalog' }));
    }

    const matchedIds = new Set();
    const merged = dbRows.map((row) => {
      const rowNameNorm = normalizeText(row.name);
      const template = templates.find(
        (t) =>
          normalizeText(t.name) === rowNameNorm ||
          t.id === String(row.id) ||
          normalizeText(t.address) === normalizeText(row.address)
      );

      if (!template) {
        return { ...buildFallbackLocationFromDbRow(row), source: 'supabase' };
      }

      matchedIds.add(template.id);
      const dbPrice = row.price_per_hour !== null && row.price_per_hour !== undefined
        ? Number(row.price_per_hour)
        : template.pricePerHour;

      return {
        ...template,
        dbLocationId: row.id,
        name: row.name || template.name,
        address: row.address || template.address,
        city: row.city || 'Bengaluru',
        lat: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : template.lat,
        lng: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : template.lng,
        pricePerHour: Number.isFinite(dbPrice) ? dbPrice : template.pricePerHour,
        dbAvailableSlots: row.available_slots !== null && row.available_slots !== undefined
          ? Number(row.available_slots)
          : null,
        source: 'supabase'
      };
    });

    // Keep any remaining local templates not yet seeded into Supabase `locations`
    templates.forEach((t) => {
      if (!matchedIds.has(t.id)) {
        merged.push({ ...t, source: 'catalog' });
      }
    });

    return merged;
  }

  function hydrateLocationWithReservations(rawLocation, activeReservations) {
    const locationReservations = (activeReservations || []).filter(
      (r) => String(r.location_id) === String(rawLocation.id)
    );
    const reservedSlotSet = new Set(locationReservations.map((r) => String(r.slot_id)));

    const slots = rawLocation.slots.map((slot) => {
      if (reservedSlotSet.has(String(slot.id))) {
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

  async function fetchLiveLocationsAndReservations() {
    const core = getCore();
    const sb = core.getSupabase();
    if (!sb) {
      return {
        dbLocations: [],
        activeReservations: [],
        error: null
      };
    }

    const [locResult, resResult] = await Promise.all([
      sb.from('locations').select('*').order('id', { ascending: true }),
      sb.rpc('get_active_slot_reservations')
    ]);

    if (locResult.error) {
      console.warn('Supabase locations query warning:', locResult.error.message);
    }
    if (resResult.error) {
      console.warn('Supabase slot reservations RPC warning:', resResult.error.message);
    }

    return {
      dbLocations: Array.isArray(locResult.data) ? locResult.data : [],
      activeReservations: Array.isArray(resResult.data) ? resResult.data : [],
      error: resResult.error || locResult.error || null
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
      const { dbLocations, activeReservations } = await fetchLiveLocationsAndReservations();
      const baseLocations = mergeDbLocationsWithTemplates(dbLocations);
      let list = baseLocations.map((loc) => hydrateLocationWithReservations(loc, activeReservations));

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
      const all = await this.getAllParkingLocations();
      return all.find((l) => String(l.id) === String(locationId)) || null;
    },

    async getAvailableParkingSlots(locationId) {
      const loc = await this.getParkingLocationById(locationId);
      if (!loc) return [];
      return loc.slots.filter((s) => s.status === 'available');
    },

    async getParkingSlotDetails(locationId, slotId) {
      const loc = await this.getParkingLocationById(locationId);
      if (!loc) return null;
      return loc.slots.find((s) => s.id === slotId || s.code === slotId) || null;
    },

    async getStats() {
      const { dbLocations, activeReservations } = await fetchLiveLocationsAndReservations();
      const allLocations = mergeDbLocationsWithTemplates(dbLocations).map((loc) =>
        hydrateLocationWithReservations(loc, activeReservations)
      );

      const totalLocations = allLocations.length;
      const totalSpaces = allLocations.reduce((sum, l) => sum + l.totalSlots, 0);
      const availableSpaces = allLocations.reduce((sum, l) => sum + l.availableSlots, 0);

      return {
        totalLocations,
        totalSpaces,
        availableSpaces,
        registeredUsers: global.ParkEaseData.DEMO_STATS.registered_users,
        activeSupabaseBookings: activeReservations.length,
        isDemo: false
      };
    },

    async getDashboardMetrics(locationId = 'all') {
      const { dbLocations, activeReservations } = await fetchLiveLocationsAndReservations();
      const allLocations = mergeDbLocationsWithTemplates(dbLocations).map((loc) =>
        hydrateLocationWithReservations(loc, activeReservations)
      );
      const scoped =
        locationId && locationId !== 'all'
          ? allLocations.filter((l) => String(l.id) === String(locationId))
          : allLocations;

      const totalSlots = scoped.reduce((sum, l) => sum + l.totalSlots, 0);
      const availableSlots = scoped.reduce((sum, l) => sum + l.availableSlots, 0);
      const occupiedSlots = scoped.reduce((sum, l) => sum + l.occupiedSlots, 0);
      const reservedSlots = scoped.reduce((sum, l) => sum + l.reservedSlots, 0);
      const availabilityPercent = totalSlots > 0 ? Math.round((availableSlots / totalSlots) * 100) : 0;

      const scopedReservations =
        locationId && locationId !== 'all'
          ? activeReservations.filter((r) => String(r.location_id) === String(locationId))
          : activeReservations;

      return {
        totalLocations: scoped.length,
        totalSlots,
        availableSlots,
        occupiedSlots,
        reservedSlots,
        availabilityPercent,
        activeBookingsCount: scopedReservations.length,
        totalBookingsCount: scopedReservations.length,
        facilities: allLocations
      };
    }
  };

  global.ParkingService = ParkingService;
})(window);
