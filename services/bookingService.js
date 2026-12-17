/* ==========================================================================
   ParkEase — Booking Service (Supabase Integrated)
   Handles booking validation, overlap prevention, Supabase persistence,
   retrieval (scoped to authenticated user or browser guest ID), and cancellation.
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

  function normalizeTimeForDb(timeStr) {
    const parts = String(timeStr || '00:00').split(':');
    const hh = String(Number(parts[0]) || 0).padStart(2, '0');
    const mm = String(Number(parts[1]) || 0).padStart(2, '0');
    return `${hh}:${mm}:00`;
  }

  function formatDisplayTime(timeStr) {
    if (!timeStr) return '';
    return String(timeStr).slice(0, 5);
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
    const cleanTime = formatDisplayTime(startTime);
    const startMs = new Date(`${bookingDate}T${cleanTime}:00`).getTime();
    const endMs = startMs + Number(durationHours || 1) * 3600 * 1000;
    return { startMs, endMs };
  }

  function computeWindowFromStartEnd(bookingDate, startTime, endTime) {
    const cleanStart = formatDisplayTime(startTime);
    const cleanEnd = formatDisplayTime(endTime);
    const startMs = new Date(`${bookingDate}T${cleanStart}:00`).getTime();
    let endMs = new Date(`${bookingDate}T${cleanEnd}:00`).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs <= startMs) {
      endMs += 24 * 3600 * 1000;
    }
    return { startMs, endMs };
  }

  function hasTimeOverlapWithRange(existingRow, bookingDate, startTime, durationHours) {
    const a = computeWindowFromStartEnd(
      existingRow.booking_date,
      existingRow.start_time,
      existingRow.end_time
    );
    const b = computeWindowBounds(bookingDate, startTime, durationHours);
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

  function enrichBookingRecord(row) {
    if (!row) return null;
    const catalog = (global.ParkEaseData && global.ParkEaseData.PARKING_LOCATIONS) || [];
    const locMeta = catalog.find(
      (l) => String(l.id) === String(row.location_id) || l.name === row.location_name
    );
    const slotMeta =
      locMeta && Array.isArray(locMeta.slots)
        ? locMeta.slots.find((s) => String(s.id) === String(row.slot_id) || s.code === row.slot_code)
        : null;

    const status = row.booking_status || 'Confirmed';
    const paymentStatus = row.payment_status || 'Pay at Facility (Demo)';
    const entryTime = formatDisplayTime(row.start_time);
    const endTime = formatDisplayTime(row.end_time);

    return {
      ...row,
      id: row.id,
      booking_id: row.booking_id,
      bookingId: row.booking_id,
      booking_reference: row.booking_id,
      user_id: row.user_id,
      location_id: row.location_id,
      locationId: row.location_id,
      locationName: row.location_name || (locMeta && locMeta.name) || 'Public Parking Facility',
      locationZone: (locMeta && locMeta.zone) || '',
      locationAddress: (locMeta && locMeta.address) || '',
      lat: locMeta ? locMeta.lat : null,
      lng: locMeta ? locMeta.lng : null,
      slot_id: row.slot_id,
      slotId: row.slot_id,
      slotCode: row.slot_code || (slotMeta && slotMeta.code) || row.slot_id,
      zone: (slotMeta && slotMeta.zone) || (locMeta && locMeta.zone) || 'Assigned Bay',
      level: (slotMeta && slotMeta.level) || '',
      driverName: row.driver_name || '',
      vehicleType: row.vehicle_type || 'Car',
      vehicleNumber: row.vehicle_number || '',
      booking_date: row.booking_date,
      entryDate: row.booking_date,
      start_time: entryTime,
      entryTime,
      end_time: endTime,
      endTime,
      duration_hours: Number(row.duration_hours),
      durationHours: Number(row.duration_hours),
      total_amount: Number(row.total_amount),
      estimatedAmount: Number(row.total_amount),
      booking_status: status,
      status,
      payment_status: paymentStatus,
      paymentStatus,
      created_at: row.created_at,
      createdAt: row.created_at
    };
  }

  async function resolveBookingOwner() {
    const core = getCore();
    if (global.AuthService && typeof global.AuthService.syncSession === 'function') {
      const authUser = await global.AuthService.syncSession();
      if (authUser && authUser.user_id) {
        return { ownerId: authUser.user_id, isGuest: false, user: authUser };
      }
    }
    return { ownerId: core.getGuestId(), isGuest: true, user: null };
  }

  let cachedBookings = [];

  const BookingService = {
    computeEndTime,
    calculateEstimatedFee,

    async createBooking(payload) {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) {
        throw new Error('Supabase client is not initialized.');
      }

      const loc = await global.ParkingService.getParkingLocationById(payload.locationId);
      if (!loc) {
        throw new Error('Selected parking location could not be found.');
      }

      const targetSlot = loc.slots.find((s) => s.id === payload.slotId);
      if (!targetSlot) {
        throw new Error('Selected parking slot could not be found.');
      }
      if (targetSlot.status === 'occupied') {
        throw new Error(`Slot ${targetSlot.code} is currently occupied. Please choose a green available slot.`);
      }

      const entryDate = payload.bookingDate || payload.entryDate;
      const startTime = formatDisplayTime(payload.startTime || payload.entryTime);
      const durationHours = Number(payload.durationHours) || 1;
      const driverName = String(payload.driverName || '').trim();
      const normalizedPlate = String(payload.vehicleNumber || '').trim().toUpperCase();
      const vehicleType = payload.vehicleType || 'Car';

      if (!entryDate || !startTime) {
        throw new Error('Entry date and start time are required.');
      }
      if (!driverName || driverName.length < 2) {
        throw new Error('Driver full name is required.');
      }
      if (!normalizedPlate || normalizedPlate.length < 4) {
        throw new Error('Valid vehicle registration number is required.');
      }

      // Pre-flight overlap check against Supabase active reservations (no PII exposed)
      const { data: activeRes, error: resCheckError } = await sb.rpc(
        'get_active_slot_reservations',
        { p_location_id: String(loc.id) }
      );

      if (resCheckError) {
        throw new Error(core.formatSupabaseError(resCheckError, 'Unable to verify slot availability in Supabase.'));
      }

      const conflicting = (activeRes || []).find((r) => {
        if (String(r.slot_id) !== String(targetSlot.id)) return false;
        return hasTimeOverlapWithRange(r, entryDate, startTime, durationHours);
      });

      if (conflicting) {
        throw new Error(
          `Slot ${targetSlot.code} already has an active reservation on ${entryDate} (${formatDisplayTime(conflicting.start_time)} – ${formatDisplayTime(conflicting.end_time)}). Please select another slot or time.`
        );
      }

      const { ownerId, isGuest } = await resolveBookingOwner();
      const pricing = calculateEstimatedFee(loc, targetSlot, durationHours);
      const endTimeDisplay = computeEndTime(startTime, durationHours);
      const randSuffix = Math.floor(100000 + Math.random() * 900000);
      const bookingRef = `PK-${new Date().getFullYear()}-${randSuffix}`;

      const insertRow = {
        booking_id: bookingRef,
        user_id: ownerId,
        location_id: String(loc.id),
        location_name: loc.name,
        slot_id: String(targetSlot.id),
        slot_code: targetSlot.code,
        driver_name: driverName,
        vehicle_type: vehicleType,
        vehicle_number: normalizedPlate,
        booking_date: entryDate,
        start_time: normalizeTimeForDb(startTime),
        end_time: normalizeTimeForDb(endTimeDisplay),
        duration_hours: durationHours,
        total_amount: pricing.totalAmount,
        booking_status: 'Confirmed',
        payment_status: 'Pay at Facility (Demo)'
      };

      let savedRow = null;

      if (!isGuest) {
        // Authenticated user: direct insert + select returning row (allowed by authenticated RLS)
        const { data, error } = await sb
          .from('bookings')
          .insert(insertRow)
          .select()
          .single();

        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Failed to save booking to Supabase.'));
        }
        savedRow = data;
      } else {
        // Guest user: insert into bookings (anon INSERT policy; anon has no direct SELECT policy)
        const { error } = await sb.from('bookings').insert(insertRow);
        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Failed to save guest booking to Supabase.'));
        }

        // Verify persisted row via guest-scoped RPC
        const { data: guestRows, error: fetchErr } = await sb.rpc('get_guest_bookings', {
          p_guest_id: ownerId
        });
        if (!fetchErr && Array.isArray(guestRows)) {
          savedRow = guestRows.find((r) => r.booking_id === bookingRef) || insertRow;
        } else {
          savedRow = { ...insertRow, created_at: new Date().toISOString() };
        }
      }

      const enriched = enrichBookingRecord(savedRow);
      cachedBookings = [enriched, ...cachedBookings.filter((b) => b.booking_id !== enriched.booking_id)];
      core.emitStateChange({ action: 'created', bookingId: bookingRef });
      return enriched;
    },

    async getAllUserBookings() {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) return [];

      const { ownerId, isGuest } = await resolveBookingOwner();
      let rows = [];

      if (!isGuest) {
        const { data, error } = await sb
          .from('bookings')
          .select('*')
          .eq('user_id', ownerId)
          .order('created_at', { ascending: false });

        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Unable to load your bookings from Supabase.'));
        }
        rows = data || [];
      } else {
        const { data, error } = await sb.rpc('get_guest_bookings', {
          p_guest_id: ownerId
        });

        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Unable to load guest bookings from Supabase.'));
        }
        rows = data || [];
      }

      const enriched = rows.map(enrichBookingRecord);
      cachedBookings = enriched;
      return enriched;
    },

    getCachedBookings() {
      return cachedBookings;
    },

    async getBookingByReferenceId(bookingRef) {
      const bookings = await this.getAllUserBookings();
      return bookings.find((b) => b.booking_id === bookingRef) || null;
    },

    async cancelBooking(bookingId) {
      const core = getCore();
      const sb = core.getSupabase();
      if (!sb) {
        throw new Error('Supabase client is not initialized.');
      }

      const { ownerId, isGuest } = await resolveBookingOwner();
      let updatedRow = null;

      if (!isGuest) {
        const { data, error } = await sb
          .from('bookings')
          .update({
            booking_status: 'Cancelled',
            payment_status: 'Voided (Demo)'
          })
          .eq('booking_id', bookingId)
          .eq('user_id', ownerId)
          .select()
          .single();

        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Unable to cancel booking in Supabase.'));
        }
        updatedRow = data;
      } else {
        const { data, error } = await sb.rpc('cancel_guest_booking', {
          p_booking_id: bookingId,
          p_guest_id: ownerId
        });

        if (error) {
          throw new Error(core.formatSupabaseError(error, 'Unable to cancel guest booking in Supabase.'));
        }
        updatedRow = Array.isArray(data) ? data[0] : data;
      }

      if (!updatedRow) {
        throw new Error('Booking record not found or you do not have permission to cancel it.');
      }

      const enriched = enrichBookingRecord(updatedRow);
      cachedBookings = cachedBookings.map((b) => (b.booking_id === bookingId ? enriched : b));
      core.emitStateChange({ action: 'cancelled', bookingId });
      return enriched;
    },

    async getPayments() {
      const bookings = await this.getAllUserBookings();
      return bookings.map((b) => ({
        payment_id: `PAY-${b.booking_id}`,
        booking_id: b.booking_id,
        user_id: b.user_id,
        amount: b.total_amount,
        currency: 'USD',
        payment_method: 'Pay at Facility (Demo)',
        payment_status: b.payment_status,
        created_at: b.created_at
      }));
    }
  };

  global.BookingService = BookingService;
})(window);
