/* ==========================================================================
   ParkEase — Booking Flow, Interactive Slot Picker, Pricing & Confirmation
   ========================================================================== */

(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const bookingForm = document.getElementById('booking-form');
    if (!bookingForm) return;

    const locationSelect = document.getElementById('booking-location');
    const slotSelect = document.getElementById('booking-slot');
    const zoneTabsEl = document.getElementById('booking-zone-tabs');
    const slotGridEl = document.getElementById('booking-slot-grid');

    const vehicleTypeSelect = document.getElementById('booking-vehicle-type');
    const vehicleNumberInput = document.getElementById('booking-vehicle-number');
    const driverNameInput = document.getElementById('booking-driver-name');
    const entryDateInput = document.getElementById('booking-date');
    const entryTimeInput = document.getElementById('booking-time');
    const durationSelect = document.getElementById('booking-duration');

    const summaryBox = document.getElementById('booking-summary-panel');
    const formSection = document.getElementById('booking-form-section');
    const confirmSection = document.getElementById('booking-confirmation-section');
    const recentList = document.getElementById('recent-demo-bookings');
    const submitBtn = document.getElementById('confirm-booking-btn');

    const params = new URLSearchParams(window.location.search);
    const prefs = global.ParkEaseAPI.getPreferences();
    const initialLocId = params.get('locationId') || prefs.lastLocationId;
    const initialSlotId = params.get('slotId');

    function formatLocalDate(d) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }

    // Smart default entry date & time (next full hour, or tomorrow 09:00 near midnight)
    const now = new Date();
    const today = formatLocalDate(now);
    const nextHour = now.getHours() + 1;
    if (nextHour >= 24) {
      const tomorrow = formatLocalDate(new Date(now.getTime() + 86400000));
      entryDateInput.value = tomorrow;
      entryTimeInput.value = '09:00';
    } else {
      entryDateInput.value = today;
      entryTimeInput.value = `${String(nextHour).padStart(2, '0')}:00`;
    }
    entryDateInput.min = today;

    const session = global.AuthService && typeof global.AuthService.syncSession === 'function'
      ? await global.AuthService.syncSession()
      : global.ParkEaseAPI.getDemoSession();
    if (session) {
      if (session.fullName) driverNameInput.value = session.fullName;
      if (session.vehicleNumber) vehicleNumberInput.value = session.vehicleNumber;
    }

    let locations = await global.ParkEaseAPI.getLocations();
    let activeZone = '';

    function populateLocations() {
      locationSelect.innerHTML = locations
        .map(
          (loc) => `
          <option value="${global.ParkEaseUI.escapeHtml(loc.id)}">
            ${global.ParkEaseUI.escapeHtml(loc.name)} (${loc.availableSlots} free · ${global.ParkEaseUI.formatCurrency(loc.pricePerHour)}/hr)
          </option>
        `
        )
        .join('');

      if (initialLocId && locations.some((l) => l.id === initialLocId)) {
        locationSelect.value = initialLocId;
      }
    }

    function getSelectedLocation() {
      return locations.find((l) => l.id === locationSelect.value) || locations[0];
    }

    function getSelectedSlot() {
      const loc = getSelectedLocation();
      return loc.slots.find((s) => s.id === slotSelect.value) || null;
    }

    function renderVisualSlotPicker() {
      if (!zoneTabsEl || !slotGridEl) return;
      const loc = getSelectedLocation();
      const zones = [...new Set(loc.slots.map((s) => s.zone))];
      if (!activeZone || !zones.includes(activeZone)) {
        const selected = getSelectedSlot();
        activeZone = selected ? selected.zone : zones[0];
      }

      zoneTabsEl.innerHTML = zones
        .map(
          (z) => `
          <button type="button" class="preview-tab ${z === activeZone ? 'active' : ''}" data-booking-zone="${global.ParkEaseUI.escapeHtml(z)}">
            ${global.ParkEaseUI.escapeHtml(z)}
          </button>
        `
        )
        .join('');

      zoneTabsEl.querySelectorAll('[data-booking-zone]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeZone = btn.getAttribute('data-booking-zone');
          renderVisualSlotPicker();
        });
      });

      const zoneSlots = loc.slots.filter((s) => s.zone === activeZone);
      global.ParkEaseUI.renderSlotLayout({
        containerEl: slotGridEl,
        slots: zoneSlots,
        zoneLabel: activeZone,
        selectedSlotId: slotSelect.value,
        onSelect: (slot) => {
          slotSelect.value = slot.id;
          activeZone = slot.zone;
          renderVisualSlotPicker();
          updateSummaryAndPrice();
          global.ParkEaseUI.showToast(`Selected slot ${slot.code} (${slot.zone}).`, 'success');
        }
      });
    }

    function populateAvailableSlots() {
      const loc = getSelectedLocation();
      const available = loc.slots.filter((s) => s.status === 'available');
      activeZone = '';

      if (!available.length) {
        slotSelect.innerHTML = '<option value="">No available slots in this facility</option>';
        submitBtn.disabled = true;
      } else {
        submitBtn.disabled = false;
        slotSelect.innerHTML = available
          .map(
            (slot) => `
            <option value="${global.ParkEaseUI.escapeHtml(slot.id)}">
              Slot ${global.ParkEaseUI.escapeHtml(slot.code)} — ${global.ParkEaseUI.escapeHtml(slot.zone)} (${global.ParkEaseUI.escapeHtml(slot.vehicleType)}, ${global.ParkEaseUI.formatCurrency(slot.pricePerHour)}/hr)
            </option>
          `
          )
          .join('');

        if (initialSlotId && available.some((s) => s.id === initialSlotId)) {
          slotSelect.value = initialSlotId;
        }
      }

      renderVisualSlotPicker();
      updateSummaryAndPrice();
    }

    function calculatePricing() {
      const loc = getSelectedLocation();
      const slot = getSelectedSlot();
      const hours = Number(durationSelect.value) || 1;
      const fee = global.BookingService.calculateEstimatedFee(loc, slot, hours);
      return {
        rate: fee.hourlyRate,
        hours: fee.hours,
        subtotal: fee.subtotal,
        serviceFee: fee.serviceFee,
        total: fee.totalAmount,
        cappedByDailyMax: fee.cappedByDailyMax
      };
    }

    function updateSummaryAndPrice() {
      const loc = getSelectedLocation();
      const slot = getSelectedSlot();
      const pricing = calculatePricing();
      const endTime = entryTimeInput.value
        ? global.BookingService.computeEndTime(entryTimeInput.value, pricing.hours)
        : '—';

      if (!summaryBox) return;

      summaryBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="font-family:var(--font-display);font-size:1.2rem;">Booking Summary</h3>
          <span class="demo-pill">Demo Estimate</span>
        </div>

        <div class="slot-detail-row">
          <span>Facility</span>
          <span style="text-align:right;">${global.ParkEaseUI.escapeHtml(loc.name)}</span>
        </div>
        <div class="slot-detail-row">
          <span>Parking Area</span>
          <span>${global.ParkEaseUI.escapeHtml(loc.zone)}</span>
        </div>
        <div class="slot-detail-row">
          <span>Selected Slot</span>
          <span style="color:var(--blue-700);">${slot ? `${global.ParkEaseUI.escapeHtml(slot.code)} (${global.ParkEaseUI.escapeHtml(slot.level)})` : 'None available'}</span>
        </div>
        <div class="slot-detail-row">
          <span>Entry &amp; Exit Window</span>
          <span>${global.ParkEaseUI.escapeHtml(entryDateInput.value || '—')} · ${global.ParkEaseUI.escapeHtml(entryTimeInput.value || '—')} – ${global.ParkEaseUI.escapeHtml(endTime)}</span>
        </div>
        <div class="slot-detail-row">
          <span>Duration</span>
          <span>${pricing.hours} ${pricing.hours === 1 ? 'hour' : 'hours'}</span>
        </div>
        <div class="slot-detail-row">
          <span>Vehicle</span>
          <span>${global.ParkEaseUI.escapeHtml(vehicleTypeSelect.value)} · ${global.ParkEaseUI.escapeHtml((vehicleNumberInput.value || 'Pending').toUpperCase())}</span>
        </div>

        <div class="price-breakdown">
          <div class="price-line">
            <span>Parking Charge (${global.ParkEaseUI.formatCurrency(pricing.rate)}/hr &times; ${pricing.hours}h)</span>
            <span>${global.ParkEaseUI.formatCurrency(pricing.subtotal)}</span>
          </div>
          ${
            pricing.cappedByDailyMax
              ? `<div class="price-line" style="color:var(--green-700);font-weight:600;"><span>Daily Max Cap Applied</span><span>${global.ParkEaseUI.formatCurrency(loc.dailyMax)}/day</span></div>`
              : ''
          }
          <div class="price-line">
            <span>Reservation Fee (Demo)</span>
            <span>${global.ParkEaseUI.formatCurrency(pricing.serviceFee)}</span>
          </div>
          <div class="price-total">
            <span>Estimated Total</span>
            <span style="color:var(--blue-700);">${global.ParkEaseUI.formatCurrency(pricing.total)}</span>
          </div>
        </div>

        <p style="font-size:0.8rem;color:var(--slate-500);">
          Payment status will be recorded as <strong>Pay at Facility (Demo)</strong>. No payment gateway is connected in this phase.
        </p>
      `;
    }

    function setFieldError(inputEl, errorId, message) {
      const errEl = document.getElementById(errorId);
      if (message) {
        inputEl.classList.add('is-invalid');
        if (errEl) errEl.textContent = message;
        return false;
      }
      inputEl.classList.remove('is-invalid');
      if (errEl) errEl.textContent = '';
      return true;
    }

    function validateBookingForm() {
      let valid = true;
      const slot = getSelectedSlot();

      if (!slot) {
        global.ParkEaseUI.showToast('Please select a facility with available slots.', 'error');
        valid = false;
      }

      if (!driverNameInput.value.trim() || driverNameInput.value.trim().length < 2) {
        valid = setFieldError(driverNameInput, 'err-driver-name', 'Enter driver full name (min 2 characters).') && valid;
      } else {
        setFieldError(driverNameInput, 'err-driver-name', '');
      }

      const plate = vehicleNumberInput.value.trim();
      if (!plate || !/^[A-Za-z0-9\-\s]{4,14}$/.test(plate)) {
        valid =
          setFieldError(vehicleNumberInput, 'err-vehicle-number', 'Enter a valid registration plate (4–14 letters/digits).') &&
          valid;
      } else {
        setFieldError(vehicleNumberInput, 'err-vehicle-number', '');
      }

      if (!entryDateInput.value || entryDateInput.value < today) {
        valid = setFieldError(entryDateInput, 'err-entry-date', 'Select today or a future entry date.') && valid;
      } else {
        setFieldError(entryDateInput, 'err-entry-date', '');
      }

      if (!entryTimeInput.value) {
        valid = setFieldError(entryTimeInput, 'err-entry-time', 'Select an arrival time.') && valid;
      } else if (entryDateInput.value === today) {
        const selectedStartMs = new Date(`${entryDateInput.value}T${entryTimeInput.value}:00`).getTime();
        if (Number.isFinite(selectedStartMs) && selectedStartMs < Date.now() - 5 * 60 * 1000) {
          valid =
            setFieldError(entryTimeInput, 'err-entry-time', 'Arrival time cannot be in the past for today.') && valid;
        } else {
          setFieldError(entryTimeInput, 'err-entry-time', '');
        }
      } else {
        setFieldError(entryTimeInput, 'err-entry-time', '');
      }

      return valid;
    }

    async function renderRecentBookings() {
      if (!recentList) return;
      try {
        const bookings = await global.ParkEaseAPI.getBookings();
        if (!bookings.length) {
          recentList.innerHTML = '<p style="font-size:0.88rem;color:var(--slate-500);">No reservations saved for this session yet.</p>';
          return;
        }

        recentList.innerHTML = bookings
          .slice(0, 3)
          .map((b) => {
            const isCancelled = b.status === 'Cancelled';
            return `
              <div class="slot-detail-row" style="align-items:center;">
                <div>
                  <strong>${global.ParkEaseUI.escapeHtml(b.bookingId)}</strong> · ${global.ParkEaseUI.escapeHtml(b.locationName)}
                  <div style="font-size:0.78rem;color:var(--slate-500);">Slot ${global.ParkEaseUI.escapeHtml(b.slotCode)} · ${global.ParkEaseUI.escapeHtml(b.vehicleNumber)} · ${global.ParkEaseUI.escapeHtml(b.entryDate)} ${global.ParkEaseUI.escapeHtml(b.entryTime)}</div>
                </div>
                <span class="badge-chip ${isCancelled ? 'cancelled' : 'confirmed'}">${global.ParkEaseUI.escapeHtml(b.status)}</span>
              </div>
            `;
          })
          .join('');
      } catch (err) {
        recentList.innerHTML = `<p style="font-size:0.86rem;color:var(--red-700);">${global.ParkEaseUI.escapeHtml(err.message)}</p>`;
      }
    }

    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateBookingForm()) return;

      const loc = getSelectedLocation();
      const slot = getSelectedSlot();
      const pricing = calculatePricing();

      submitBtn.disabled = true;
      const originalText = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span class="spinner"></span> Confirming Booking...';

      try {
        const record = await global.ParkEaseAPI.createBooking({
          locationId: loc.id,
          locationName: loc.name,
          locationZone: loc.zone,
          locationAddress: loc.address,
          lat: loc.lat,
          lng: loc.lng,
          slotId: slot.id,
          slotCode: slot.code,
          zone: slot.zone,
          level: slot.level,
          driverName: driverNameInput.value.trim(),
          vehicleType: vehicleTypeSelect.value,
          vehicleNumber: vehicleNumberInput.value.trim().toUpperCase(),
          entryDate: entryDateInput.value,
          entryTime: entryTimeInput.value,
          durationHours: pricing.hours,
          estimatedAmount: pricing.total
        });

        formSection.style.display = 'none';
        confirmSection.style.display = 'block';

        const directionsUrl = global.ParkEaseUI.buildGoogleMapsUrl(loc);
        confirmSection.innerHTML = `
          <div class="confirmation-card">
            <div class="confirm-header">
              <div class="confirm-icon">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <span class="demo-pill" style="margin-bottom:8px;">Booking Saved to Supabase</span>
              <h2 style="font-family:var(--font-display);font-size:1.75rem;">Parking Slot Reserved!</h2>
              <p style="color:var(--slate-600);margin-top:4px;">Your booking is confirmed and stored in Supabase. Slot <strong>${global.ParkEaseUI.escapeHtml(record.slotCode)}</strong> is now marked reserved.</p>
            </div>

            <div class="confirm-receipt-grid">
              <div class="receipt-item">
                <small>Booking Reference</small>
                <strong>${global.ParkEaseUI.escapeHtml(record.bookingId)}</strong>
              </div>
              <div class="receipt-item">
                <small>Booking Status</small>
                <strong style="color:var(--green-700);">${global.ParkEaseUI.escapeHtml(record.status)}</strong>
              </div>
              <div class="receipt-item">
                <small>Parking Location</small>
                <strong>${global.ParkEaseUI.escapeHtml(record.locationName)}</strong>
              </div>
              <div class="receipt-item">
                <small>Slot &amp; Area</small>
                <strong>${global.ParkEaseUI.escapeHtml(record.slotCode)} · ${global.ParkEaseUI.escapeHtml(record.zone)}</strong>
              </div>
              <div class="receipt-item">
                <small>Vehicle Number</small>
                <strong>${global.ParkEaseUI.escapeHtml(record.vehicleNumber)} (${global.ParkEaseUI.escapeHtml(record.vehicleType)})</strong>
              </div>
              <div class="receipt-item">
                <small>Time Window</small>
                <strong>${global.ParkEaseUI.escapeHtml(record.entryDate)} · ${global.ParkEaseUI.escapeHtml(record.entryTime)} – ${global.ParkEaseUI.escapeHtml(record.endTime || '')}</strong>
              </div>
              <div class="receipt-item">
                <small>Duration</small>
                <strong>${record.durationHours} ${record.durationHours === 1 ? 'hour' : 'hours'}</strong>
              </div>
              <div class="receipt-item">
                <small>Estimated Fee &amp; Payment</small>
                <strong style="color:var(--blue-700);">${global.ParkEaseUI.formatCurrency(record.estimatedAmount)} · ${global.ParkEaseUI.escapeHtml(record.paymentStatus)}</strong>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;">
              <a href="my-bookings.html" class="btn btn-primary">Go to My Bookings</a>
              <a href="dashboard.html" class="btn btn-navy">View Live Dashboard</a>
              <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">Get Google Maps Directions</a>
              <a href="parking-details.html?id=${encodeURIComponent(record.locationId)}" class="btn btn-outline">View Updated Slot Map</a>
            </div>
            <div style="margin-top:14px;text-align:center;">
              <button type="button" id="new-booking-btn" class="btn btn-ghost btn-sm">Create Another Reservation</button>
            </div>
          </div>
        `;

        document.getElementById('new-booking-btn').addEventListener('click', () => {
          window.location.href = 'booking.html';
        });

        global.ParkEaseUI.showToast(`Confirmed booking ${record.bookingId} for slot ${record.slotCode}.`, 'success');
      } catch (err) {
        global.ParkEaseUI.showToast(err.message || 'Could not complete booking.', 'error');
        locations = await global.ParkEaseAPI.getLocations();
        populateAvailableSlots();
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    });

    locationSelect.addEventListener('change', () => {
      global.ParkEaseAPI.savePreferences({ lastLocationId: locationSelect.value });
      populateAvailableSlots();
    });

    slotSelect.addEventListener('change', () => {
      const selected = getSelectedSlot();
      if (selected) activeZone = selected.zone;
      renderVisualSlotPicker();
      updateSummaryAndPrice();
    });

    [vehicleTypeSelect, vehicleNumberInput, entryDateInput, entryTimeInput, durationSelect].forEach((el) =>
      el.addEventListener('input', updateSummaryAndPrice)
    );
    durationSelect.addEventListener('change', updateSummaryAndPrice);
    vehicleTypeSelect.addEventListener('change', updateSummaryAndPrice);

    populateLocations();
    populateAvailableSlots();
    await renderRecentBookings();
  });
})(window);
