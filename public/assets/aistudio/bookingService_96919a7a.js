/* ==========================================================================
   ParkEase — Booking Service
   Handles booking creation, overlap prevention, lookup, and cancellation.
   Prepares relational Booking, Vehicle, and Payment records for MySQL.
   ========================================================================== */

(function (global) {
  'use strict';

  function getCore() {
    return global.ParkEaseCoreAPI;
  }

  function toMinutes(timeStr) {
    const [hh, mm] = String(timeStr || '00:00').split(':').map(Number);
    return (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0);
  }

  function computeEndTime(startTime, durationHours) {
    const startMins = toMinutes(startTime);
    const totalMins = startMins + Math.round(Number(durationHours || 1) * 60);
    const wrappedMins = totalMins % (24 * 60);
    const hh = String(Math.floor(wrappedMins / 60)).padStart(2, '0');
    const mm = String(wrappedMins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function computeWindowBounds(bookingDate, startTime, durationHours) {
    const startMs = new Date(`${bookingDate}T${startTime}:00`).getTime();
    const endMs = startMs + Number(durationHours || 1) * 3600 * 1000;
    return { startMs, endMs };
  }

  function hasTimeOverlap(bookingA, bookingB) {
    const a = computeWindowBounds(bookingA.bookingDate, bookingA.startTime, bookingA.durationHours);
    const b = computeWindowBounds(bookingB.bookingDate, bookingB.startTime, bookingB.durationHours);
    if (!Number.isFinite(a.startMs) || !Number.isFinite(b.startMs)) return false;
    return a.startMs < b.endMs && b.startMs < a.endMs;
  }

  function calculateEstimatedFee(location, slot, durationHours) {
    const hours = Number(durationHours) || 1;
    const rate = slot ? slot.pricePerHour : location.pricePerHour;
    const rawSubtotal = Number((rate * hours).toFixed(2));
    const maxCap = Number((location.dailyMax * Math.ceil(hours / 24)).toFixed(2));
    const subtotal = Math.min(rawSubtotal, maxCap);
    const serviceFee = 0.5;
    const totalAmount = Number((subtotal + serviceFee).toFixed(2));
    return {
      hourlyRate: rate,
      hours,
      subtotal,
      serviceFee,
      totalAmount,
      cappedByDailyMax: subtotal < rawSubtotal
    };
  }

  const BookingService = {
    computeEndTime,
    calculateEstimatedFee,

    async createBooking(payload) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest('/bookings', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 420));

      const loc = await global.ParkingService.getParkingLocationById(payload.locationId);
      if (!loc) {
        throw new Error('Selected parking location could not be found.');
      }

      const targetSlot = loc.slots.find((s) => s.id === payload.slotId);
      if (!targetSlot || targetSlot.status !== 'available') {
        throw new Error('Selected slot is no longer available. Please choose another green slot.');
      }

      const existingBookings = core.readStorage(core.STORAGE_KEYS.BOOKINGS, []);
      const entryDate = payload.bookingDate || payload.entryDate;
      const startTime = payload.startTime || payload.entryTime;
      const durationHours = Number(payload.durationHours) || 1;

      // Prevent duplicate / overlapping time-period bookings for the same slot
      const conflicting = existingBookings.find((b) => {
        const isActive = (b.booking_status || b.status) !== 'Cancelled';
        if (!isActive) return false;
        if ((b.slot_id || b.slotId) !== payload.slotId) return false;
        return hasTimeOverlap(
          {
            bookingDate: b.booking_date || b.entryDate,
            startTime: b.start_time || b.entryTime,
            durationHours: b.duration_hours || b.durationHours
          },
          { bookingDate: entryDate, startTime, durationHours }
        );
      });

      if (conflicting) {
        throw new Error(
          `Slot ${targetSlot.code} already has an active reservation (${conflicting.booking_reference || conflicting.bookingId}) overlapping this time window.`
        );
      }

      const currentUser = global.AuthService ? global.AuthService.getCurrentUser() : null;
      const userId = payload.userId || (currentUser && currentUser.user_id) || 'usr-demo-guest';
      const normalizedPlate = String(payload.vehicleNumber || '').trim().toUpperCase();

      // Upsert Vehicle record (MySQL Vehicles table shape)
      const vehicles = core.readStorage(core.STORAGE_KEYS.VEHICLES, [...global.ParkEaseData.VEHICLES]);
      let vehicleRecord = vehicles.find(
        (v) => v.registration_number === normalizedPlate && v.user_id === userId
      );
      if (!vehicleRecord) {
        vehicleRecord = {
          vehicle_id: `veh-${Date.now()}`,
          user_id: userId,
          registration_number: normalizedPlate,
          vehicle_type: payload.vehicleType || 'Car',
          label: `${payload.vehicleType || 'Car'} (${normalizedPlate})`,
          created_at: new Date().toISOString()
        };
        vehicles.unshift(vehicleRecord);
        core.writeStorage(core.STORAGE_KEYS.VEHICLES, vehicles.slice(0, 30));
      }

      const pricing = calculateEstimatedFee(loc, targetSlot, durationHours);
      const endTime = computeEndTime(startTime, durationHours);
      const createdAt = new Date().toISOString();
      const randSuffix = Math.floor(1000 + Math.random() * 9000);
      const bookingRef = `PK-${new Date().getFullYear()}-${randSuffix}`;

      // Reserve slot locally
      const reservedMap = core.readStorage(core.STORAGE_KEYS.RESERVED_SLOTS, {});
      reservedMap[payload.slotId] = {
        bookingId: bookingRef,
        bookedAt: createdAt,
        vehicleNumber: normalizedPlate
      };
      core.writeStorage(core.STORAGE_KEYS.RESERVED_SLOTS, reservedMap);

      // Relational Booking record (mirrors future MySQL Bookings table + UI conveniences)
      const bookingRecord = {
        booking_id: bookingRef,
        bookingId: bookingRef,
        booking_reference: bookingRef,
        user_id: userId,
        location_id: loc.id,
        locationId: loc.id,
        locationName: loc.name,
        locationZone: loc.zone,
        locationAddress: loc.address,
        lat: loc.lat,
        lng: loc.lng,
        slot_id: targetSlot.id,
        slotId: targetSlot.id,
        slotCode: targetSlot.code,
        zone: targetSlot.zone,
        level: targetSlot.level,
        vehicle_id: vehicleRecord.vehicle_id,
        driverName: payload.driverName,
        vehicleType: payload.vehicleType,
        vehicleNumber: normalizedPlate,
        booking_date: entryDate,
        entryDate,
        start_time: startTime,
        entryTime: startTime,
        end_time: endTime,
        endTime,
        duration_hours: durationHours,
        durationHours,
        total_amount: pricing.totalAmount,
        estimatedAmount: pricing.totalAmount,
        booking_status: 'Confirmed',
        status: 'Confirmed',
        payment_status: 'Pay at Facility (Demo)',
        paymentStatus: 'Pay at Facility (Demo)',
        created_at: createdAt,
        createdAt
      };

      // Save booking to Supabase
      const { error } = await global.supabaseClient
        .from('bookings')
        .insert({
          booking_id: bookingRef,
          user_id: userId,
          location_id: String(loc.id),
          location_name: loc.name,
          slot_id: String(targetSlot.id),
          slot_code: targetSlot.code,
          driver_name: payload.driverName,
          vehicle_type: payload.vehicleType || 'Car',
          vehicle_number: normalizedPlate,
          booking_date: entryDate,
          start_time: startTime,
          end_time: endTime,
          duration_hours: durationHours,
          total_amount: pricing.totalAmount,
          booking_status: 'Confirmed',
          payment_status: 'Pay at Facility (Demo)'
        });

      if (error) {
        console.error('Supabase booking error:', error);
        throw new Error(error.message);
      }

      console.log('Booking successfully saved to Supabase!');


      existingBookings.unshift(bookingRecord);
      core.writeStorage(core.STORAGE_KEYS.BOOKINGS, existingBookings.slice(0, 50));

      // Linked Payment record (mirrors future MySQL Payments table)
      const paymentRecord = {
        payment_id: `PAY-${new Date().getFullYear()}-${randSuffix}`,
        booking_id: bookingRef,
        user_id: userId,
        amount: pricing.totalAmount,
        currency: 'USD',
        payment_method: 'Pay at Facility (Demo)',
        payment_status: 'Pay at Facility (Demo)',
        transaction_ref: `DEMO-TXN-${randSuffix}`,
        created_at: createdAt
      };
      const payments = core.readStorage(core.STORAGE_KEYS.PAYMENTS, []);
      payments.unshift(paymentRecord);
      core.writeStorage(core.STORAGE_KEYS.PAYMENTS, payments.slice(0, 50));

      core.emitStateChange({ action: 'created', bookingId: bookingRef });
      return bookingRecord;
    },

    async getAllUserBookings(userId = null) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        const q = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
        return core.apiRequest(`/bookings${q}`);
      }

      const bookings = core.readStorage(core.STORAGE_KEYS.BOOKINGS, []);
      if (!userId) return bookings;
      return bookings.filter((b) => (b.user_id || 'usr-demo-guest') === userId);
    },

    async getBookingByReferenceId(bookingRef) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(`/bookings/${encodeURIComponent(bookingRef)}`);
      }

      const bookings = core.readStorage(core.STORAGE_KEYS.BOOKINGS, []);
      return bookings.find((b) => (b.booking_reference || b.bookingId) === bookingRef) || null;
    },

    async cancelBooking(bookingId) {
      const core = getCore();
      if (!core.API_CONFIG.USE_MOCK_DATA) {
        return core.apiRequest(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
          method: 'POST'
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 350));

      const existing = core.readStorage(core.STORAGE_KEYS.BOOKINGS, []);
      const idx = existing.findIndex((b) => (b.booking_id || b.bookingId) === bookingId);
      if (idx === -1) {
        throw new Error('Booking record not found.');
      }

      const target = existing[idx];
      if ((target.booking_status || target.status) === 'Cancelled') {
        return target;
      }

      const cancelledAt = new Date().toISOString();
      const updated = {
        ...target,
        booking_status: 'Cancelled',
        status: 'Cancelled',
        payment_status: 'Voided (Demo)',
        paymentStatus: 'Voided (Demo)',
        cancelled_at: cancelledAt,
        cancelledAt
      };
      existing[idx] = updated;
      core.writeStorage(core.STORAGE_KEYS.BOOKINGS, existing);

      // Update linked Payment record
      const payments = core.readStorage(core.STORAGE_KEYS.PAYMENTS, []);
      const pIdx = payments.findIndex((p) => p.booking_id === bookingId);
      if (pIdx !== -1) {
        payments[pIdx] = { ...payments[pIdx], payment_status: 'Voided (Demo)' };
        core.writeStorage(core.STORAGE_KEYS.PAYMENTS, payments);
      }

      // Release slot if no other active booking holds it
      const slotId = target.slot_id || target.slotId;
      const stillHeld = existing.some(
        (b) => (b.slot_id || b.slotId) === slotId && (b.booking_status || b.status) !== 'Cancelled'
      );
      if (!stillHeld) {
        const reservedMap = core.readStorage(core.STORAGE_KEYS.RESERVED_SLOTS, {});
        if (reservedMap[slotId]) {
          delete reservedMap[slotId];
          core.writeStorage(core.STORAGE_KEYS.RESERVED_SLOTS, reservedMap);
        }
      }

      core.emitStateChange({ action: 'cancelled', bookingId });
      return updated;
    },

    getPayments() {
      const core = getCore();
      return core.readStorage(core.STORAGE_KEYS.PAYMENTS, []);
    }
  };

  global.BookingService = BookingService;
})(window);
