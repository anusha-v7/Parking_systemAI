/* ==========================================================================
   ParkEase — My Bookings Page Controller
   Displays booking history, reference IDs, payment status, search/status
   tabs, and confirmed cancellation that frees reserved slots.
   ========================================================================== */

(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const gridEl = document.getElementById('my-bookings-grid');
    if (!gridEl) return;

    const searchInput = document.getElementById('bookings-search');
    const tabBtns = document.querySelectorAll('[data-booking-filter]');
    const emptyStateEl = document.getElementById('bookings-empty-state');
    const summaryBarEl = document.getElementById('bookings-summary-counts');

    let statusFilter = 'all';

    async function renderBookings() {
      let allBookings = [];
      try {
        allBookings = await global.ParkEaseAPI.getBookings();
      } catch (err) {
        gridEl.innerHTML = '';
        gridEl.style.display = 'none';
        emptyStateEl.style.display = 'block';
        const emptyMsg = document.getElementById('bookings-empty-message');
        if (emptyMsg) {
          emptyMsg.textContent = err.message || 'Unable to load bookings from Supabase.';
        }
        global.ParkEaseUI.showToast(err.message || 'Unable to load bookings.', 'error');
        return;
      }

      const query = (searchInput.value || '').trim().toLowerCase();

      const activeCount = allBookings.filter((b) => b.status !== 'Cancelled').length;
      const cancelledCount = allBookings.filter((b) => b.status === 'Cancelled').length;

      if (summaryBarEl) {
        summaryBarEl.innerHTML = `
          <span class="badge-chip info">Total: ${allBookings.length}</span>
          <span class="badge-chip confirmed">Active: ${activeCount}</span>
          <span class="badge-chip cancelled">Cancelled: ${cancelledCount}</span>
        `;
      }

      let filtered = allBookings.filter((b) => {
        if (statusFilter === 'active' && b.status === 'Cancelled') return false;
        if (statusFilter === 'cancelled' && b.status !== 'Cancelled') return false;
        if (query) {
          return (
            (b.bookingId || '').toLowerCase().includes(query) ||
            (b.locationName || '').toLowerCase().includes(query) ||
            (b.vehicleNumber || '').toLowerCase().includes(query) ||
            (b.slotCode || '').toLowerCase().includes(query)
          );
        }
        return true;
      });

      if (!filtered.length) {
        gridEl.innerHTML = '';
        gridEl.style.display = 'none';
        emptyStateEl.style.display = 'block';
        const emptyMsg = document.getElementById('bookings-empty-message');
        if (emptyMsg) {
          emptyMsg.textContent = allBookings.length
            ? 'No bookings match your current filter or search query.'
            : 'You have not made any parking reservations in this browser yet.';
        }
        return;
      }

      emptyStateEl.style.display = 'none';
      gridEl.style.display = 'grid';

      gridEl.innerHTML = filtered
        .map((b) => {
          const isCancelled = b.status === 'Cancelled';
          const directionsUrl = global.ParkEaseUI.buildGoogleMapsUrl({
            lat: b.lat,
            lng: b.lng,
            address: b.locationAddress,
            name: b.locationName
          });
          const detailsUrl = `parking-details.html?id=${encodeURIComponent(b.locationId)}`;

          return `
            <article class="booking-record-card">
              <div class="booking-record-header">
                <div>
                  <span style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--slate-500);">Booking Reference</span>
                  <h3 style="font-family:var(--font-display);font-size:1.18rem;color:var(--navy-900);">${global.ParkEaseUI.escapeHtml(b.bookingId)}</h3>
                </div>
                <span class="badge-chip ${isCancelled ? 'cancelled' : 'confirmed'}">${global.ParkEaseUI.escapeHtml(b.status)}</span>
              </div>

              <div>
                <div style="font-weight:700;font-size:1rem;color:var(--navy-900);">${global.ParkEaseUI.escapeHtml(b.locationName)}</div>
                <div style="font-size:0.84rem;color:var(--slate-600);">${global.ParkEaseUI.escapeHtml(b.locationAddress || b.zone || '')}</div>
              </div>

              <div class="booking-record-meta">
                <div>
                  <small>Parking Slot</small>
                  <strong>${global.ParkEaseUI.escapeHtml(b.slotCode)} · ${global.ParkEaseUI.escapeHtml(b.zone || 'Assigned Bay')}</strong>
                </div>
                <div>
                  <small>Vehicle</small>
                  <strong>${global.ParkEaseUI.escapeHtml(b.vehicleNumber)} (${global.ParkEaseUI.escapeHtml(b.vehicleType)})</strong>
                </div>
                <div>
                  <small>Date &amp; Time Window</small>
                  <strong>${global.ParkEaseUI.escapeHtml(b.entryDate)} · ${global.ParkEaseUI.escapeHtml(b.entryTime)}${b.endTime ? ` – ${global.ParkEaseUI.escapeHtml(b.endTime)}` : ''}</strong>
                </div>
                <div>
                  <small>Duration &amp; Fee</small>
                  <strong>${b.durationHours}h · ${global.ParkEaseUI.formatCurrency(b.estimatedAmount)}</strong>
                </div>
                <div style="grid-column:1/-1;">
                  <small>Payment Status</small>
                  <span class="badge-chip ${isCancelled ? 'cancelled' : 'pending'}" style="margin-top:4px;">
                    ${global.ParkEaseUI.escapeHtml(b.paymentStatus || 'Pay at Facility (Demo)')}
                  </span>
                </div>
              </div>

              <div class="booking-record-actions">
                <a href="${detailsUrl}" class="btn btn-outline btn-sm">Facility Layout</a>
                <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">Directions</a>
                ${
                  !isCancelled
                    ? `<button type="button" class="btn btn-danger-outline btn-sm" style="margin-left:auto;" data-cancel-booking="${global.ParkEaseUI.escapeHtml(b.bookingId)}">Cancel Booking</button>`
                    : `<span style="margin-left:auto;font-size:0.8rem;color:var(--slate-500);align-self:center;">Slot Released</span>`
                }
              </div>
            </article>
          `;
        })
        .join('');

      gridEl.querySelectorAll('[data-cancel-booking]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const bookingId = btn.getAttribute('data-cancel-booking');
          const confirmed = await global.ParkEaseUI.showConfirmModal({
            title: 'Confirm Booking Cancellation',
            message: `Cancel reservation ${bookingId}? Its assigned parking slot will immediately become available again.`,
            confirmLabel: 'Cancel Reservation',
            cancelLabel: 'Keep Reservation',
            tone: 'danger'
          });

          if (!confirmed) return;

          btn.disabled = true;
          try {
            await global.ParkEaseAPI.cancelBooking(bookingId);
            global.ParkEaseUI.showToast(`Reservation ${bookingId} cancelled. Slot is now available.`, 'success');
            await renderBookings();
          } catch (err) {
            global.ParkEaseUI.showToast(err.message || 'Unable to cancel booking.', 'error');
            btn.disabled = false;
          }
        });
      });
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        statusFilter = btn.getAttribute('data-booking-filter');
        tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
        renderBookings();
      });
    });

    searchInput.addEventListener('input', renderBookings);
    window.addEventListener('parkease:bookings-changed', renderBookings);
    renderBookings();
  });
})(window);
