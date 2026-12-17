/* ==========================================================================
   ParkEase — Find Parking Discovery & Parking Details Page Controller
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Find Parking Page (pages/find-parking.html)
     ------------------------------------------------------------------------ */
  async function initFindParkingPage() {
    const listContainer = document.getElementById('parking-results-list');
    if (!listContainer) return;

    const searchInput = document.getElementById('filter-query');
    const areaSelect = document.getElementById('filter-area');
    const vehicleSelect = document.getElementById('filter-vehicle');
    const priceSelect = document.getElementById('filter-price');
    const availabilitySelect = document.getElementById('filter-availability');
    const sortSelect = document.getElementById('filter-sort');
    const resetBtn = document.getElementById('filter-reset-btn');
    const resultsCountEl = document.getElementById('results-count');
    const listViewBtn = document.getElementById('btn-list-view');
    const mapViewBtn = document.getElementById('btn-map-view');
    const mapSection = document.getElementById('parking-map-section');
    const emptyState = document.getElementById('parking-empty-state');
    const emptyResetBtn = document.getElementById('empty-reset-btn');

    // Populate Parking Area dropdown
    if (areaSelect) {
      const areas = global.ParkEaseAPI.getAreas();
      areaSelect.innerHTML =
        '<option value="all">All Areas</option>' +
        areas.map((a) => `<option value="${global.ParkEaseUI.escapeHtml(a)}">${global.ParkEaseUI.escapeHtml(a)}</option>`).join('');
    }

    // Restore saved preferences, overridden by any explicit URL search params
    const savedPrefs = global.ParkEaseAPI.getPreferences();
    const params = new URLSearchParams(window.location.search);

    searchInput.value = params.has('query') ? params.get('query') : (savedPrefs.query || '');
    if (areaSelect) areaSelect.value = params.get('area') || savedPrefs.area || 'all';
    vehicleSelect.value = params.get('vehicle') || savedPrefs.vehicleType || 'all';
    priceSelect.value = savedPrefs.maxPrice || '0';
    availabilitySelect.value = savedPrefs.availability || 'all';
    sortSelect.value = savedPrefs.sortBy || 'distance';

    let currentView = params.get('view') || savedPrefs.view || 'list';
    if (currentView !== 'map' && currentView !== 'list') currentView = 'list';
    let filteredLocations = [];
    let selectedMapLocation = null;

    function getFilterState() {
      return {
        query: searchInput.value,
        area: areaSelect ? areaSelect.value : 'all',
        vehicleType: vehicleSelect.value,
        maxPrice: priceSelect.value,
        availability: availabilitySelect.value,
        sortBy: sortSelect.value
      };
    }

    async function applyFiltersAndRender() {
      const state = getFilterState();
      global.ParkEaseAPI.savePreferences({ ...state, view: currentView });
      filteredLocations = await global.ParkEaseAPI.getLocations(state);

      if (!selectedMapLocation || !filteredLocations.some((l) => l.id === selectedMapLocation.id)) {
        selectedMapLocation = filteredLocations[0] || null;
      }

      resultsCountEl.textContent = `${filteredLocations.length} demonstration parking ${
        filteredLocations.length === 1 ? 'facility' : 'facilities'
      } found`;

      if (filteredLocations.length === 0) {
        listContainer.innerHTML = '';
        listContainer.style.display = 'none';
        mapSection.style.display = 'none';
        emptyState.style.display = 'block';
        return;
      }

      emptyState.style.display = 'none';

      if (currentView === 'list') {
        listContainer.style.display = 'grid';
        mapSection.style.display = 'none';
        listContainer.innerHTML = filteredLocations.map(global.ParkEaseUI.createParkingCardHTML).join('');
      } else {
        listContainer.style.display = 'none';
        mapSection.style.display = 'grid';
        renderMapSidebar();
        global.ParkEaseMap.renderMap('find-parking-map', filteredLocations, {
          selectedId: selectedMapLocation ? selectedMapLocation.id : null,
          onSelect: (loc) => {
            selectedMapLocation = loc;
            renderMapSidebar();
          }
        });
      }
    }

    function renderMapSidebar() {
      const selectedBox = document.getElementById('map-selected-facility');
      const quickList = document.getElementById('map-facility-list');
      if (!selectedBox || !quickList) return;

      if (selectedMapLocation) {
        const avail = global.ParkEaseAPI.getAvailabilityStatus(selectedMapLocation);
        const directionsUrl = global.ParkEaseUI.buildGoogleMapsUrl(selectedMapLocation);
        const detailsUrl = `parking-details.html?id=${encodeURIComponent(selectedMapLocation.id)}`;
        const bookUrl = `booking.html?locationId=${encodeURIComponent(selectedMapLocation.id)}`;

        selectedBox.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span class="demo-pill">Demo Coordinates</span>
            <span class="availability-count ${avail.cssClass}" style="font-size:0.84rem;">${avail.label}</span>
          </div>
          <h3 style="font-family:var(--font-display);font-size:1.15rem;margin-bottom:4px;">${global.ParkEaseUI.escapeHtml(selectedMapLocation.name)}</h3>
          <p style="font-size:0.86rem;color:var(--slate-600);margin-bottom:12px;">${global.ParkEaseUI.escapeHtml(selectedMapLocation.address)}</p>
          <div class="slot-detail-row">
            <span>Available Bays</span>
            <span style="color:var(--green-700);">${selectedMapLocation.availableSlots} / ${selectedMapLocation.totalSlots}</span>
          </div>
          <div class="slot-detail-row">
            <span>Hourly Rate</span>
            <span>${global.ParkEaseUI.formatCurrency(selectedMapLocation.pricePerHour)}/hr</span>
          </div>
          <div class="slot-detail-row">
            <span>Coordinates</span>
            <span>${selectedMapLocation.lat.toFixed(4)}, ${selectedMapLocation.lng.toFixed(4)}</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;">
            <a href="${detailsUrl}" class="btn btn-primary btn-sm">View Details</a>
            <a href="${bookUrl}" class="btn btn-navy btn-sm">Book Slot</a>
            <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="grid-column:1/-1;">
              Get Directions (Google Maps)
            </a>
          </div>
        `;
      }

      quickList.innerHTML = filteredLocations
        .map((loc) => {
          const isActive = selectedMapLocation && selectedMapLocation.id === loc.id;
          return `
            <div class="map-list-item ${isActive ? 'active' : ''}" data-map-loc="${global.ParkEaseUI.escapeHtml(loc.id)}">
              <div>
                <div style="font-weight:700;font-size:0.88rem;color:var(--navy-900);">${global.ParkEaseUI.escapeHtml(loc.name)}</div>
                <div style="font-size:0.78rem;color:var(--slate-500);">${loc.distanceKm.toFixed(1)} km · ${global.ParkEaseUI.formatCurrency(loc.pricePerHour)}/hr</div>
              </div>
              <span style="font-size:0.8rem;font-weight:700;color:var(--green-700);white-space:nowrap;">${loc.availableSlots} free</span>
            </div>
          `;
        })
        .join('');

      quickList.querySelectorAll('.map-list-item').forEach((item) => {
        item.addEventListener('click', () => {
          const id = item.getAttribute('data-map-loc');
          const found = filteredLocations.find((l) => l.id === id);
          if (found) {
            selectedMapLocation = found;
            renderMapSidebar();
            global.ParkEaseMap.renderMap('find-parking-map', filteredLocations, {
              selectedId: found.id,
              onSelect: (loc) => {
                selectedMapLocation = loc;
                renderMapSidebar();
              }
            });
          }
        });
      });
    }

    function setView(view) {
      currentView = view;
      listViewBtn.classList.toggle('active', view === 'list');
      mapViewBtn.classList.toggle('active', view === 'map');
      applyFiltersAndRender();
    }

    function resetFilters() {
      searchInput.value = '';
      if (areaSelect) areaSelect.value = 'all';
      vehicleSelect.value = 'all';
      priceSelect.value = '0';
      availabilitySelect.value = 'all';
      sortSelect.value = 'distance';
      global.ParkEaseAPI.clearPreferences();
      applyFiltersAndRender();
      global.ParkEaseUI.showToast('Filters reset to show all demonstration facilities.', 'info');
    }

    [searchInput].forEach((el) => el.addEventListener('input', applyFiltersAndRender));
    [areaSelect, vehicleSelect, priceSelect, availabilitySelect, sortSelect]
      .filter(Boolean)
      .forEach((el) => el.addEventListener('change', applyFiltersAndRender));
    resetBtn.addEventListener('click', resetFilters);
    if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetFilters);

    listViewBtn.addEventListener('click', () => setView('list'));
    mapViewBtn.addEventListener('click', () => setView('map'));

    setView(currentView);
  }

  /* ------------------------------------------------------------------------
     2. Parking Details Page (pages/parking-details.html)
     ------------------------------------------------------------------------ */
  async function initParkingDetailsPage() {
    const detailsRoot = document.getElementById('parking-details-root');
    if (!detailsRoot) return;

    const params = new URLSearchParams(window.location.search);
    const locationId = params.get('id') || 'loc-central-plaza';
    const location = await global.ParkEaseAPI.getLocationById(locationId);

    if (!location) {
      document.title = 'Facility Not Found — ParkEase';
      const titleEl = document.getElementById('details-title');
      const subtitleEl = document.getElementById('details-subtitle');
      if (titleEl) titleEl.textContent = 'Parking Facility Not Found';
      if (subtitleEl) subtitleEl.textContent = 'The requested parking facility ID could not be located.';
      detailsRoot.innerHTML = `
        <div class="container">
          <div class="empty-state">
            <h3>Parking Location Not Found</h3>
            <p>We could not find a parking facility matching "${global.ParkEaseUI.escapeHtml(locationId)}".</p>
            <a href="find-parking.html" class="btn btn-primary">Browse All Parking Locations</a>
          </div>
        </div>
      `;
      return;
    }

    document.title = `${location.name} — ParkEase`;

    // Breadcrumb & header
    const titleEl = document.getElementById('details-title');
    const breadcrumbEl = document.getElementById('details-breadcrumb-name');
    const subtitleEl = document.getElementById('details-subtitle');
    if (titleEl) titleEl.textContent = location.name;
    if (breadcrumbEl) breadcrumbEl.textContent = location.name;
    if (subtitleEl) subtitleEl.textContent = `${location.address} · ${location.facilityType} (Demonstration Facility)`;

    // Gallery
    const mainImg = document.getElementById('details-main-img');
    const thumbsWrap = document.getElementById('details-thumbs');
    if (mainImg && thumbsWrap) {
      mainImg.src = global.ParkEaseUI.assetPath(location.gallery[0]);
      mainImg.alt = location.name;

      thumbsWrap.innerHTML = location.gallery
        .map(
          (imgPath, idx) => `
          <img src="${global.ParkEaseUI.assetPath(imgPath)}" alt="${global.ParkEaseUI.escapeHtml(location.name)} view ${idx + 1}" class="details-thumb ${idx === 0 ? 'active' : ''}" data-thumb-src="${global.ParkEaseUI.assetPath(imgPath)}" />
        `
        )
        .join('');

      thumbsWrap.querySelectorAll('.details-thumb').forEach((thumb) => {
        thumb.addEventListener('click', () => {
          mainImg.src = thumb.getAttribute('data-thumb-src');
          thumbsWrap.querySelectorAll('.details-thumb').forEach((t) => t.classList.remove('active'));
          thumb.classList.add('active');
        });
      });
    }

    // Summary KPI & Info
    const summaryContainer = document.getElementById('details-summary-body');
    const avail = global.ParkEaseAPI.getAvailabilityStatus(location);
    const directionsUrl = global.ParkEaseUI.buildGoogleMapsUrl(location);
    const bookUrl = `booking.html?locationId=${encodeURIComponent(location.id)}`;

    if (summaryContainer) {
      summaryContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
          <span class="status-pill ${location.isOpen ? 'open' : 'closed'}" style="position:static;">
            ${location.is24Hours ? 'Open 24/7' : `Hours: ${location.openTime} – ${location.closeTime}`}
          </span>
          <span class="demo-pill">Demo Facility</span>
        </div>

        <p style="color:var(--slate-600);font-size:0.94rem;margin-bottom:16px;">${global.ParkEaseUI.escapeHtml(location.description)}</p>

        <div class="details-kpi-grid">
          <div class="kpi-box">
            <div class="kpi-val">${location.totalSlots}</div>
            <div class="kpi-lbl">Total Capacity</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val" style="color:var(--green-700);">${location.availableSlots}</div>
            <div class="kpi-lbl">Available</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-val" style="color:var(--red-700);">${location.occupiedSlots + location.reservedSlots}</div>
            <div class="kpi-lbl">Occupied / Reserved</div>
          </div>
        </div>

        <div class="slot-detail-row">
          <span>Hourly Rate</span>
          <span>${global.ParkEaseUI.formatCurrency(location.pricePerHour)} / hour</span>
        </div>
        <div class="slot-detail-row">
          <span>Daily Maximum</span>
          <span>${global.ParkEaseUI.formatCurrency(location.dailyMax)} / day</span>
        </div>
        <div class="slot-detail-row">
          <span>Vehicle Types</span>
          <span>${global.ParkEaseUI.escapeHtml(location.vehicleTypes.join(', '))}</span>
        </div>
        <div class="slot-detail-row">
          <span>Distance (Sample)</span>
          <span>${location.distanceKm.toFixed(1)} km</span>
        </div>

        <div style="margin-top:16px;">
          <strong style="font-size:0.86rem;color:var(--navy-800);">Facilities &amp; Amenities</strong>
          <div class="amenities-list">
            ${location.amenities.map((a) => `<span class="amenity-chip">${global.ParkEaseUI.escapeHtml(a)}</span>`).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:22px;">
          <a href="${bookUrl}" class="btn btn-primary">Book Parking</a>
          <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">Get Directions</a>
        </div>
      `;
    }

    // Interactive Slot Map grouped by zone
    initInteractiveSlotLayout(location);

    // Location Mini Map
    global.ParkEaseMap.renderMap('details-location-map', [location], {
      selectedId: location.id,
      zoom: 15
    });
  }

  function initInteractiveSlotLayout(location) {
    const zoneTabsEl = document.getElementById('details-zone-tabs');
    const bayLayoutEl = document.getElementById('details-bay-layout');
    const panelEl = document.getElementById('selected-slot-panel');
    if (!zoneTabsEl || !bayLayoutEl || !panelEl) return;

    const zones = [...new Set(location.slots.map((s) => s.zone))];
    let activeZone = zones[0];
    let selectedSlot = null;

    function renderZoneSlots() {
      zoneTabsEl.innerHTML = zones
        .map(
          (z) => `
          <button type="button" class="preview-tab ${z === activeZone ? 'active' : ''}" data-zone-name="${global.ParkEaseUI.escapeHtml(z)}">
            ${global.ParkEaseUI.escapeHtml(z)}
          </button>
        `
        )
        .join('');

      zoneTabsEl.querySelectorAll('.preview-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeZone = btn.getAttribute('data-zone-name');
          renderZoneSlots();
        });
      });

      const zoneSlots = location.slots.filter((s) => s.zone === activeZone);
      global.ParkEaseUI.renderSlotLayout({
        containerEl: bayLayoutEl,
        slots: zoneSlots,
        zoneLabel: activeZone,
        selectedSlotId: selectedSlot ? selectedSlot.id : null,
        onSelect: (slot) => {
          selectedSlot = slot;
          renderZoneSlots();
          renderSelectedPanel();
          global.ParkEaseUI.showToast(`Selected slot ${slot.code} in ${slot.zone}.`, 'success');
        }
      });
    }

    function renderSelectedPanel() {
      if (!selectedSlot) {
        panelEl.innerHTML = `
          <span class="demo-pill" style="margin-bottom:10px;">Slot Selection</span>
          <h3 style="font-family:var(--font-display);font-size:1.2rem;margin-bottom:8px;">Select an Available Slot</h3>
          <p style="font-size:0.9rem;color:var(--slate-600);margin-bottom:18px;">
            Click any green bay (e.g., A01, B02) on the facility map to inspect its details and reserve it for your visit.
          </p>
          <div class="slot-detail-row">
            <span>Available in Facility</span>
            <span style="color:var(--green-700);">${location.availableSlots} bays</span>
          </div>
          <div class="slot-detail-row">
            <span>Base Hourly Rate</span>
            <span>${global.ParkEaseUI.formatCurrency(location.pricePerHour)}/hr</span>
          </div>
          <a href="booking.html?locationId=${encodeURIComponent(location.id)}" class="btn btn-outline btn-block" style="margin-top:18px;">
            Auto-Assign Best Available Slot
          </a>
        `;
        return;
      }

      const bookHref = `booking.html?locationId=${encodeURIComponent(location.id)}&slotId=${encodeURIComponent(selectedSlot.id)}`;
      panelEl.innerHTML = `
        <span class="status-pill open" style="position:static;margin-bottom:12px;">Available &amp; Selected</span>
        <h3 style="font-family:var(--font-display);font-size:1.4rem;margin-bottom:4px;">Slot ${global.ParkEaseUI.escapeHtml(selectedSlot.code)}</h3>
        <p style="font-size:0.88rem;color:var(--slate-600);margin-bottom:16px;">${global.ParkEaseUI.escapeHtml(selectedSlot.zone)}</p>

        <div class="slot-detail-row">
          <span>Level / Deck</span>
          <span>${global.ParkEaseUI.escapeHtml(selectedSlot.level)}</span>
        </div>
        <div class="slot-detail-row">
          <span>Vehicle Designation</span>
          <span>${global.ParkEaseUI.escapeHtml(selectedSlot.vehicleType)}</span>
        </div>
        <div class="slot-detail-row">
          <span>Coverage</span>
          <span>${selectedSlot.covered ? 'Covered Bay' : 'Open Air'}</span>
        </div>
        <div class="slot-detail-row">
          <span>Hourly Rate</span>
          <span>${global.ParkEaseUI.formatCurrency(selectedSlot.pricePerHour)} / hr</span>
        </div>

        <a href="${bookHref}" class="btn btn-primary btn-block" style="margin-top:20px;">
          Book Slot ${global.ParkEaseUI.escapeHtml(selectedSlot.code)}
        </a>
      `;
    }

    renderZoneSlots();
    renderSelectedPanel();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initFindParkingPage();
    initParkingDetailsPage();
  });
})(window);
