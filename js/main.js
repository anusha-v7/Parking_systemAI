/* ==========================================================================
   ParkEase — Shared UI Utilities, Navigation, Toast & Homepage Logic
   ========================================================================== */

(function (global) {
  'use strict';

  function isSubPage() {
    return window.location.pathname.includes('/pages/');
  }

  function assetPath(relPath) {
    if (!relPath) return '';
    if (/^(https?:)?\/\//.test(relPath) || relPath.startsWith('/')) return relPath;
    return isSubPage() ? `../${relPath}` : relPath;
  }

  function pageUrl(pagePath) {
    if (isSubPage()) {
      return pagePath.replace(/^pages\//, '');
    }
    return pagePath;
  }

  function formatCurrency(amount) {
    return `$${Number(amount).toFixed(2)}`;
  }

  function buildGoogleMapsUrl(location) {
    if (location && typeof location.lat === 'number' && typeof location.lng === 'number') {
      return `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`;
    }
    const query = encodeURIComponent(location.address || location.name || 'Public Parking');
    return `https://www.google.com/maps/dir/?api=1&destination=${query}`;
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" aria-label="Dismiss notification" style="background:none;border:none;color:inherit;cursor:pointer;font-size:1.1rem;line-height:1;">&times;</button>
    `;

    toast.querySelector('button').addEventListener('click', () => toast.remove());
    container.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 3800);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Reusable Parking Card Renderer (used on Homepage & Find Parking page)
   */
  function createParkingCardHTML(location) {
    const availStatus = global.ParkEaseAPI.getAvailabilityStatus(location);
    const detailsHref = `${pageUrl('pages/parking-details.html')}?id=${encodeURIComponent(location.id)}`;
    const directionsHref = buildGoogleMapsUrl(location);
    const occupancyPct = location.occupancyRate;

    const statusBadgeClass = !location.isOpen
      ? 'closed'
      : availStatus.key === 'limited'
      ? 'limited'
      : 'open';

    const statusBadgeText = !location.isOpen
      ? 'Closed'
      : location.is24Hours
      ? 'Open 24/7'
      : `Open · ${location.openTime}–${location.closeTime}`;

    const vehicleTags = location.vehicleTypes
      .map((type) => `<span class="meta-tag">${escapeHtml(type)}</span>`)
      .join('');

    return `
      <article class="parking-card" data-location-id="${escapeHtml(location.id)}">
        <div class="parking-card-media">
          <img src="${escapeHtml(assetPath(location.image))}" alt="${escapeHtml(location.name)}" loading="lazy" />
          <div class="card-badges-top">
            <span class="status-pill ${statusBadgeClass}">${escapeHtml(statusBadgeText)}</span>
            <span class="price-badge">${formatCurrency(location.pricePerHour)}/hr</span>
          </div>
          <span class="distance-chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${location.distanceKm.toFixed(1)} km away
          </span>
        </div>
        <div class="parking-card-body">
          <h3 class="parking-card-title">${escapeHtml(location.name)}</h3>
          <p class="parking-card-address">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;margin-top:2px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            <span>${escapeHtml(location.address)}</span>
          </p>

          <div class="availability-box">
            <div class="availability-row">
              <span class="availability-count ${availStatus.cssClass}">
                ${location.availableSlots} / ${location.totalSlots} slots available
              </span>
              <span style="color:var(--slate-500);font-weight:600;">${occupancyPct}% occupied</span>
            </div>
            <div class="occupancy-bar" aria-label="Occupancy ${occupancyPct}%">
              <div class="occupancy-fill ${availStatus.cssClass}" style="width: ${occupancyPct}%"></div>
            </div>
          </div>

          <div class="card-meta-tags">
            <span class="meta-tag">${escapeHtml(location.facilityType)}</span>
            ${vehicleTags}
          </div>

          <div class="parking-card-actions">
            <a href="${detailsHref}" class="btn btn-primary btn-sm">View Details</a>
            <a href="${directionsHref}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Get Directions</a>
          </div>
        </div>
      </article>
    `;
  }

  /**
   * Setup mobile navigation & demo session badge in navbar
   */
  function initNavigation() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const drawer = document.getElementById('mobile-drawer');

    if (menuBtn && drawer) {
      menuBtn.addEventListener('click', () => {
        const isOpen = drawer.classList.toggle('open');
        menuBtn.setAttribute('aria-expanded', String(isOpen));
      });

      drawer.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => {
          drawer.classList.remove('open');
          menuBtn.setAttribute('aria-expanded', 'false');
        });
      });
    }

    renderAuthNavState();
  }

  function renderAuthNavState() {
    const session = global.ParkEaseAPI.getDemoSession();
    const authContainers = document.querySelectorAll('[data-auth-nav]');

    authContainers.forEach((container) => {
      if (session) {
        const initials = (session.fullName || 'D')
          .split(' ')
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        container.innerHTML = `
          <a href="${pageUrl('pages/profile.html')}" class="user-badge" title="View demonstration profile">
            <span class="user-avatar">${escapeHtml(initials)}</span>
            <span>${escapeHtml(session.fullName || session.full_name || 'Driver')}</span>
          </a>
          <button type="button" class="btn btn-ghost btn-sm" data-logout-btn>Logout</button>
        `;

        container.querySelector('[data-logout-btn]').addEventListener('click', async () => {
          await global.ParkEaseAPI.logoutDemoUser();
          renderAuthNavState();
          showToast('Signed out of your ParkEase session.', 'info');
          if (window.location.pathname.endsWith('/profile.html')) {
            window.location.reload();
          }
        });
      } else {
        container.innerHTML = `
          <a href="${pageUrl('pages/login.html')}" class="btn btn-ghost btn-sm">Login</a>
          <a href="${pageUrl('pages/register.html')}" class="btn btn-outline btn-sm">Register</a>
        `;
      }
    });
  }

  /**
   * Homepage-specific initialization
   */
  async function initHomePage() {
    const heroForm = document.getElementById('hero-search-form');
    if (!heroForm) return; // Not on homepage

    // Set sensible default date (today) and time
    const dateInput = document.getElementById('hero-date');
    const timeInput = document.getElementById('hero-time');
    if (dateInput && !dateInput.value) {
      const now = new Date();
      dateInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    if (timeInput && !timeInput.value) {
      timeInput.value = '09:00';
    }

    // Quick location tags
    document.querySelectorAll('[data-quick-query]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const locInput = document.getElementById('hero-location');
        if (locInput) {
          locInput.value = btn.getAttribute('data-quick-query');
          locInput.focus();
        }
      });
    });

    heroForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const params = new URLSearchParams();
      const query = document.getElementById('hero-location').value.trim();
      const date = dateInput ? dateInput.value : '';
      const time = timeInput ? timeInput.value : '';
      const vehicle = document.getElementById('hero-vehicle').value;

      if (query) params.set('query', query);
      if (date) params.set('date', date);
      if (time) params.set('time', time);
      if (vehicle && vehicle !== 'all') params.set('vehicle', vehicle);

      window.location.href = `pages/find-parking.html?${params.toString()}`;
    });

    // Load stats (and refresh when bookings are created or cancelled)
    async function refreshHomeStats() {
      const stats = await global.ParkEaseAPI.getStats();
      const statEls = {
        locations: document.getElementById('stat-locations'),
        spaces: document.getElementById('stat-spaces'),
        available: document.getElementById('stat-available'),
        users: document.getElementById('stat-users')
      };
      if (statEls.locations) statEls.locations.textContent = stats.totalLocations.toLocaleString();
      if (statEls.spaces) statEls.spaces.textContent = stats.totalSpaces.toLocaleString();
      if (statEls.available) statEls.available.textContent = stats.availableSpaces.toLocaleString();
      if (statEls.users) statEls.users.textContent = stats.registeredUsers.toLocaleString();
    }
    await refreshHomeStats();
    window.addEventListener('parkease:bookings-changed', refreshHomeStats);

    // Load featured locations (top 4)
    const locations = await global.ParkEaseAPI.getLocations({ sortBy: 'distance' });
    const featuredGrid = document.getElementById('featured-locations-grid');
    if (featuredGrid) {
      featuredGrid.innerHTML = locations.slice(0, 4).map(createParkingCardHTML).join('');
    }

    // Interactive Availability Preview widget on Homepage
    initHomeAvailabilityPreview(locations);
  }

  function initHomeAvailabilityPreview(locations) {
    const tabsWrap = document.getElementById('preview-facility-tabs');
    const gridWrap = document.getElementById('preview-slot-grid');
    const selectedInfo = document.getElementById('preview-selected-info');
    if (!tabsWrap || !gridWrap || !locations.length) return;

    let activeLocation = locations[0];
    let selectedSlot = null;

    function renderPreview() {
      tabsWrap.innerHTML = locations
        .slice(0, 4)
        .map(
          (loc) => `
          <button type="button" class="preview-tab ${loc.id === activeLocation.id ? 'active' : ''}" data-loc-id="${escapeHtml(loc.id)}">
            ${escapeHtml(loc.zone)}
          </button>
        `
        )
        .join('');

      tabsWrap.querySelectorAll('.preview-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-loc-id');
          activeLocation = locations.find((l) => l.id === id) || locations[0];
          selectedSlot = null;
          renderPreview();
        });
      });

      const sampleSlots = activeLocation.slots.slice(0, 18);
      gridWrap.innerHTML = sampleSlots
        .map((slot) => {
          const isSelected = selectedSlot && selectedSlot.id === slot.id;
          return `
            <button type="button"
              class="parking-slot ${slot.status} ${isSelected ? 'selected' : ''}"
              data-slot-id="${escapeHtml(slot.id)}"
              title="Slot ${escapeHtml(slot.code)} — ${escapeHtml(slot.status)}">
              <span>${escapeHtml(slot.code)}</span>
              <span class="slot-sub">${escapeHtml(slot.vehicleType)}</span>
            </button>
          `;
        })
        .join('');

      gridWrap.querySelectorAll('.parking-slot').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slotId = btn.getAttribute('data-slot-id');
          const slot = sampleSlots.find((s) => s.id === slotId);
          if (!slot) return;
          if (slot.status !== 'available') {
            showToast(`Slot ${slot.code} is currently ${slot.status}. Please pick a green slot.`, 'warning');
            return;
          }
          selectedSlot = slot;
          renderPreview();
        });
      });

      if (selectedInfo) {
        const bookingLink = selectedSlot
          ? `pages/booking.html?locationId=${encodeURIComponent(activeLocation.id)}&slotId=${encodeURIComponent(selectedSlot.id)}`
          : `pages/parking-details.html?id=${encodeURIComponent(activeLocation.id)}`;

        selectedInfo.innerHTML = `
          <div>
            <span class="demo-pill" style="margin-bottom:12px;">Interactive Sample Layout</span>
            <h3 style="font-family:var(--font-display);font-size:1.25rem;margin-bottom:6px;">${escapeHtml(activeLocation.name)}</h3>
            <p style="font-size:0.9rem;color:var(--slate-600);margin-bottom:16px;">${escapeHtml(activeLocation.address)}</p>
            <div class="slot-detail-row">
              <span>Available Slots</span>
              <span style="color:var(--green-700);">${activeLocation.availableSlots} of ${activeLocation.totalSlots}</span>
            </div>
            <div class="slot-detail-row">
              <span>Hourly Rate</span>
              <span>${formatCurrency(activeLocation.pricePerHour)}/hr</span>
            </div>
            <div class="slot-detail-row">
              <span>Selected Slot</span>
              <span>${selectedSlot ? `${escapeHtml(selectedSlot.code)} (${escapeHtml(selectedSlot.vehicleType)})` : 'Click a green slot'}</span>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap;">
            <a href="${bookingLink}" class="btn btn-primary" style="flex:1;">
              ${selectedSlot ? `Reserve Slot ${escapeHtml(selectedSlot.code)}` : 'Inspect Full Layout'}
            </a>
            <a href="pages/parking-details.html?id=${encodeURIComponent(activeLocation.id)}" class="btn btn-outline">Details</a>
          </div>
        `;
      }
    }

    renderPreview();
  }

  /**
   * Accessible Confirmation Modal Dialog (Promise<boolean>)
   */
  function showConfirmModal(options = {}) {
    const title = options.title || 'Confirm Action';
    const message = options.message || 'Are you sure you want to continue?';
    const confirmLabel = options.confirmLabel || 'Confirm';
    const cancelLabel = options.cancelLabel || 'Cancel';
    const isDanger = options.tone === 'danger';

    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-dialog-title">
          <div class="modal-header">
            <h3 id="modal-dialog-title">${escapeHtml(title)}</h3>
            <button type="button" class="modal-close-btn" aria-label="Close dialog">&times;</button>
          </div>
          <div class="modal-body">${escapeHtml(message)}</div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline btn-sm" data-modal-cancel>${escapeHtml(cancelLabel)}</button>
            <button type="button" class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm" data-modal-confirm>${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;

      function cleanup(result) {
        document.removeEventListener('keydown', onKeyDown);
        backdrop.remove();
        resolve(result);
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') cleanup(false);
      }

      backdrop.querySelector('.modal-close-btn').addEventListener('click', () => cleanup(false));
      backdrop.querySelector('[data-modal-cancel]').addEventListener('click', () => cleanup(false));
      backdrop.querySelector('[data-modal-confirm]').addEventListener('click', () => cleanup(true));
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) cleanup(false);
      });
      document.addEventListener('keydown', onKeyDown);
      document.body.appendChild(backdrop);
      backdrop.querySelector('[data-modal-confirm]').focus();
    });
  }

  /**
   * Reusable Interactive Slot Grid Renderer (used on Details & Booking pages)
   */
  function renderSlotLayout({ containerEl, slots, zoneLabel, selectedSlotId, onSelect }) {
    if (!containerEl) return;
    const midpoint = Math.ceil(slots.length / 2);
    const topRow = slots.slice(0, midpoint);
    const bottomRow = slots.slice(midpoint);

    const renderRow = (rowSlots) =>
      rowSlots
        .map((slot) => {
          const isSelected = selectedSlotId && selectedSlotId === slot.id;
          return `
            <button type="button"
              class="parking-slot ${slot.status} ${isSelected ? 'selected' : ''}"
              data-slot-id="${escapeHtml(slot.id)}"
              aria-label="Parking slot ${escapeHtml(slot.code)}, status ${escapeHtml(slot.status)}">
              <span>${escapeHtml(slot.code)}</span>
              <span class="slot-sub">${escapeHtml(slot.vehicleType)}</span>
            </button>
          `;
        })
        .join('');

    containerEl.innerHTML = `
      <div class="bay-row">${renderRow(topRow)}</div>
      <div class="drive-lane">&larr; Drive Lane · ${escapeHtml(zoneLabel)} &rarr;</div>
      ${bottomRow.length ? `<div class="bay-row">${renderRow(bottomRow)}</div>` : ''}
    `;

    containerEl.querySelectorAll('.parking-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotId = btn.getAttribute('data-slot-id');
        const slot = slots.find((s) => s.id === slotId);
        if (!slot) return;
        if (slot.status !== 'available') {
          showToast(
            `Slot ${slot.code} is ${slot.status} and cannot be selected. Choose a green available slot.`,
            'warning'
          );
          return;
        }
        if (typeof onSelect === 'function') onSelect(slot);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (global.AuthService && typeof global.AuthService.syncSession === 'function') {
      await global.AuthService.syncSession();
    }
    initNavigation();
    window.addEventListener('parkease:auth-changed', renderAuthNavState);
    initHomePage();
  });

  global.ParkEaseUI = {
    assetPath,
    pageUrl,
    formatCurrency,
    buildGoogleMapsUrl,
    showToast,
    showConfirmModal,
    renderSlotLayout,
    escapeHtml,
    createParkingCardHTML,
    renderAuthNavState
  };
})(window);
