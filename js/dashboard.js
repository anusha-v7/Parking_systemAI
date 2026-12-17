/* ==========================================================================
   ParkEase — Live Dashboard Controller
   Dynamically recalculates slot counts, availability %, and active bookings
   whenever reservations are created or cancelled in browser state.
   ========================================================================== */

(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const scopeSelect = document.getElementById('dashboard-facility-scope');
    if (!scopeSelect) return;

    const kpiEls = {
      total: document.getElementById('kpi-total-slots'),
      available: document.getElementById('kpi-available-slots'),
      occupied: document.getElementById('kpi-occupied-slots'),
      reserved: document.getElementById('kpi-reserved-slots'),
      bookings: document.getElementById('kpi-current-bookings'),
      percent: document.getElementById('kpi-availability-pct'),
      percentBar: document.getElementById('kpi-availability-bar')
    };

    const facilityListEl = document.getElementById('dashboard-facility-breakdown');
    const activeFeedEl = document.getElementById('dashboard-active-bookings');
    const refreshBtn = document.getElementById('dashboard-refresh-btn');

    let isInitialized = false;

    async function renderDashboard() {
      const selectedScope = scopeSelect.value || 'all';
      const metrics = await global.ParkEaseAPI.getDashboardMetrics(selectedScope);

      if (!isInitialized) {
        scopeSelect.innerHTML =
          '<option value="all">All Demonstration Facilities</option>' +
          metrics.facilities
            .map(
              (f) =>
                `<option value="${global.ParkEaseUI.escapeHtml(f.id)}">${global.ParkEaseUI.escapeHtml(f.name)} (${global.ParkEaseUI.escapeHtml(f.zone)})</option>`
            )
            .join('');
        isInitialized = true;
      }

      if (kpiEls.total) kpiEls.total.textContent = metrics.totalSlots.toLocaleString();
      if (kpiEls.available) kpiEls.available.textContent = metrics.availableSlots.toLocaleString();
      if (kpiEls.occupied) kpiEls.occupied.textContent = metrics.occupiedSlots.toLocaleString();
      if (kpiEls.reserved) kpiEls.reserved.textContent = metrics.reservedSlots.toLocaleString();
      if (kpiEls.bookings) kpiEls.bookings.textContent = metrics.activeBookingsCount.toLocaleString();
      if (kpiEls.percent) kpiEls.percent.textContent = `${metrics.availabilityPercent}%`;
      if (kpiEls.percentBar) {
        kpiEls.percentBar.style.width = `${metrics.availabilityPercent}%`;
        kpiEls.percentBar.className = `occupancy-fill ${
          metrics.availabilityPercent > 35 ? 'available' : metrics.availabilityPercent > 15 ? 'limited' : 'full'
        }`;
      }

      renderFacilityBreakdown(metrics.facilities, selectedScope);
      await renderActiveBookingsFeed(selectedScope);
    }

    function renderFacilityBreakdown(facilities, selectedScope) {
      if (!facilityListEl) return;
      const list = selectedScope === 'all' ? facilities : facilities.filter((f) => f.id === selectedScope);

      facilityListEl.innerHTML = list
        .map((loc) => {
          const availStatus = global.ParkEaseAPI.getAvailabilityStatus(loc);
          return `
            <div class="facility-metric-row">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
                <div>
                  <strong style="font-size:1rem;color:var(--navy-900);">${global.ParkEaseUI.escapeHtml(loc.name)}</strong>
                  <div style="font-size:0.82rem;color:var(--slate-500);">${global.ParkEaseUI.escapeHtml(loc.zone)} · ${global.ParkEaseUI.formatCurrency(loc.pricePerHour)}/hr</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <span class="badge-chip ${availStatus.key === 'available' ? 'confirmed' : availStatus.key === 'limited' ? 'pending' : 'cancelled'}">
                    ${loc.availabilityPercent}% Available
                  </span>
                  <a href="parking-details.html?id=${encodeURIComponent(loc.id)}" class="btn btn-outline btn-sm">Slots</a>
                  <a href="booking.html?locationId=${encodeURIComponent(loc.id)}" class="btn btn-primary btn-sm">Book</a>
                </div>
              </div>

              <div class="occupancy-bar" style="height:9px;margin-bottom:8px;">
                <div class="occupancy-fill ${availStatus.cssClass}" style="width:${loc.availabilityPercent}%"></div>
              </div>

              <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:0.82rem;color:var(--slate-600);">
                <span>Total: <strong>${loc.totalSlots}</strong></span>
                <span style="color:var(--green-700);">Available: <strong>${loc.availableSlots}</strong></span>
                <span style="color:var(--red-700);">Occupied: <strong>${loc.occupiedSlots}</strong></span>
                <span style="color:var(--orange-700);">Reserved: <strong>${loc.reservedSlots}</strong></span>
              </div>
            </div>
          `;
        })
        .join('');
    }

    async function renderActiveBookingsFeed(selectedScope) {
      if (!activeFeedEl) return;
      let allBookings = [];
      try {
        allBookings = await global.ParkEaseAPI.getBookings();
      } catch (err) {
        activeFeedEl.innerHTML = `<div class="empty-state" style="padding:24px 18px;"><p style="color:var(--red-700);font-size:0.88rem;">${global.ParkEaseUI.escapeHtml(err.message)}</p></div>`;
        return;
      }
      const active = allBookings.filter((b) => {
        if (b.status === 'Cancelled') return false;
        return selectedScope === 'all' ? true : b.locationId === selectedScope;
      });

      if (!active.length) {
        activeFeedEl.innerHTML = `
          <div class="empty-state" style="padding:32px 18px;">
            <h3>No Active Reservations</h3>
            <p style="font-size:0.88rem;">Reserve a slot to see live dashboard counts update immediately.</p>
            <a href="booking.html" class="btn btn-primary btn-sm">Reserve a Slot</a>
          </div>
        `;
        return;
      }

      activeFeedEl.innerHTML = active
        .map(
          (b) => `
          <div class="facility-metric-row">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <strong>${global.ParkEaseUI.escapeHtml(b.bookingId)}</strong>
              <span class="badge-chip confirmed">${global.ParkEaseUI.escapeHtml(b.status)}</span>
            </div>
            <div style="font-size:0.86rem;color:var(--navy-800);font-weight:600;">${global.ParkEaseUI.escapeHtml(b.locationName)}</div>
            <div style="font-size:0.82rem;color:var(--slate-600);margin:4px 0 10px;">
              Slot <strong>${global.ParkEaseUI.escapeHtml(b.slotCode)}</strong> · ${global.ParkEaseUI.escapeHtml(b.vehicleNumber)} · ${global.ParkEaseUI.escapeHtml(b.entryDate)} ${global.ParkEaseUI.escapeHtml(b.entryTime)}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <span style="font-weight:700;color:var(--blue-700);">${global.ParkEaseUI.formatCurrency(b.estimatedAmount)}</span>
              <button type="button" class="btn btn-danger-outline btn-sm" data-dash-cancel="${global.ParkEaseUI.escapeHtml(b.bookingId)}">
                Cancel Booking
              </button>
            </div>
          </div>
        `
        )
        .join('');

      activeFeedEl.querySelectorAll('[data-dash-cancel]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const bookingId = btn.getAttribute('data-dash-cancel');
          const confirmed = await global.ParkEaseUI.showConfirmModal({
            title: 'Cancel Reservation?',
            message: `Are you sure you want to cancel booking ${bookingId}? This will release the reserved parking slot back to available status.`,
            confirmLabel: 'Yes, Cancel Booking',
            cancelLabel: 'Keep Booking',
            tone: 'danger'
          });
          if (!confirmed) return;

          await global.ParkEaseAPI.cancelBooking(bookingId);
          global.ParkEaseUI.showToast(`Booking ${bookingId} cancelled and slot released.`, 'info');
          renderDashboard();
        });
      });
    }

    scopeSelect.addEventListener('change', renderDashboard);
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        await renderDashboard();
        refreshBtn.disabled = false;
        global.ParkEaseUI.showToast('Dashboard metrics refreshed from Supabase.', 'success');
      });
    }

    window.addEventListener('parkease:bookings-changed', renderDashboard);
    renderDashboard();
  });
})(window);
