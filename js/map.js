/* ==========================================================================
   ParkEase — Interactive Map Controller (Leaflet + OpenStreetMap)
   Clearly identifies demonstration locations and coordinates.
   Includes a graceful interactive fallback view if Leaflet CDN is offline.
   ========================================================================== */

(function (global) {
  'use strict';

  const ParkEaseMap = {
    instances: {},

    renderMap(containerId, locations, options = {}) {
      const container = document.getElementById(containerId);
      if (!container) return null;

      const onSelect = typeof options.onSelect === 'function' ? options.onSelect : () => {};
      const selectedId = options.selectedId || (locations[0] && locations[0].id) || null;
      const zoom = options.zoom || 13;

      // Destroy previous instance if re-rendering
      if (this.instances[containerId]) {
        try {
          this.instances[containerId].remove();
        } catch (e) {
          // Ignore cleanup errors
        }
        delete this.instances[containerId];
      }

      container.innerHTML = '';

      if (!locations || !locations.length) {
        container.innerHTML = `
          <div style="height:100%;display:grid;place-items:center;background:var(--slate-100);color:var(--slate-600);padding:24px;text-align:center;">
            <div>
              <strong>No matching locations to display on map</strong>
              <p style="font-size:0.86rem;margin-top:4px;">Adjust your filters to view demonstration parking markers.</p>
            </div>
          </div>
        `;
        return null;
      }

      // If Leaflet CDN is unavailable, render clean interactive coordinate canvas fallback
      if (typeof global.L === 'undefined') {
        this.renderOfflineFallbackMap(container, locations, selectedId, onSelect);
        return null;
      }

      const centerLat = locations.reduce((sum, l) => sum + l.lat, 0) / locations.length;
      const centerLng = locations.reduce((sum, l) => sum + l.lng, 0) / locations.length;

      const map = global.L.map(containerId, {
        zoomControl: true,
        scrollWheelZoom: true
      }).setView([centerLat, centerLng], zoom);

      global.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors · ParkEase Demo Coordinates'
      }).addTo(map);

      const markers = [];
      const bounds = [];

      locations.forEach((loc) => {
        const status = global.ParkEaseAPI.getAvailabilityStatus(loc);
        const icon = global.L.divIcon({
          className: 'custom-parking-pin',
          html: `<div class="pin-bubble ${status.cssClass}">${loc.availableSlots} free · $${loc.pricePerHour.toFixed(2)}</div>`,
          iconSize: [120, 30],
          iconAnchor: [60, 15]
        });

        const marker = global.L.marker([loc.lat, loc.lng], { icon }).addTo(map);
        const directionsUrl = global.ParkEaseUI.buildGoogleMapsUrl(loc);
        const detailsUrl = `${global.ParkEaseUI.pageUrl('pages/parking-details.html')}?id=${encodeURIComponent(loc.id)}`;

        marker.bindPopup(`
          <div style="min-width:210px;font-family:var(--font-sans);">
            <div style="font-size:0.72rem;font-weight:700;color:#b45309;margin-bottom:2px;">DEMO LOCATION</div>
            <strong style="font-size:0.95rem;color:#0f172a;display:block;margin-bottom:4px;">${global.ParkEaseUI.escapeHtml(loc.name)}</strong>
            <div style="font-size:0.82rem;color:#475569;margin-bottom:6px;">${global.ParkEaseUI.escapeHtml(loc.address)}</div>
            <div style="font-size:0.84rem;font-weight:700;color:#15803d;margin-bottom:8px;">
              ${loc.availableSlots} / ${loc.totalSlots} slots available · ${global.ParkEaseUI.formatCurrency(loc.pricePerHour)}/hr
            </div>
            <div style="display:flex;gap:8px;">
              <a href="${detailsUrl}" style="flex:1;text-align:center;padding:6px 10px;background:#2563eb;color:#fff;border-radius:6px;font-size:0.78rem;font-weight:600;">Details</a>
              <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="flex:1;text-align:center;padding:6px 10px;border:1px solid #cbd5e1;color:#0f172a;border-radius:6px;font-size:0.78rem;font-weight:600;">Directions</a>
            </div>
          </div>
        `);

        marker.on('click', () => {
          onSelect(loc);
        });

        if (loc.id === selectedId) {
          setTimeout(() => marker.openPopup(), 250);
        }

        markers.push(marker);
        bounds.push([loc.lat, loc.lng]);
      });

      if (locations.length > 1) {
        map.fitBounds(bounds, { padding: [44, 44] });
      }

      this.instances[containerId] = map;
      setTimeout(() => map.invalidateSize(), 120);
      return map;
    },

    renderOfflineFallbackMap(container, locations, selectedId, onSelect) {
      const lats = locations.map((l) => l.lat);
      const lngs = locations.map((l) => l.lng);
      const minLat = Math.min(...lats) - 0.005;
      const maxLat = Math.max(...lats) + 0.005;
      const minLng = Math.min(...lngs) - 0.006;
      const maxLng = Math.max(...lngs) + 0.006;

      container.style.position = 'relative';
      container.style.background = 'linear-gradient(135deg, #e2e8f0 0%, #f1f5f9 100%)';
      container.style.overflow = 'hidden';

      let html = `
        <div style="position:absolute;inset:0;background-image:linear-gradient(rgba(148,163,184,0.22) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,0.22) 1px,transparent 1px);background-size:40px 40px;"></div>
        <div style="position:absolute;top:12px;left:12px;background:rgba(255,255,255,0.92);padding:6px 12px;border-radius:999px;font-size:0.76rem;font-weight:600;color:var(--navy-800);border:1px solid var(--slate-300);z-index:2;">
          Interactive Coordinate Grid (Demo Map Fallback)
        </div>
      `;

      locations.forEach((loc) => {
        const status = global.ParkEaseAPI.getAvailabilityStatus(loc);
        const leftPct = 12 + ((loc.lng - minLng) / Math.max(0.001, maxLng - minLng)) * 76;
        const topPct = 15 + ((maxLat - loc.lat) / Math.max(0.001, maxLat - minLat)) * 70;
        const isSelected = loc.id === selectedId;

        html += `
          <button type="button"
            class="pin-bubble ${status.cssClass}"
            data-fallback-pin="${global.ParkEaseUI.escapeHtml(loc.id)}"
            style="position:absolute;left:${leftPct}%;top:${topPct}%;transform:translate(-50%,-50%) ${isSelected ? 'scale(1.12)' : ''};cursor:pointer;z-index:${isSelected ? 4 : 3};">
            ${global.ParkEaseUI.escapeHtml(loc.zone)}: ${loc.availableSlots} free
          </button>
        `;
      });

      container.innerHTML = html;
      container.querySelectorAll('[data-fallback-pin]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-fallback-pin');
          const found = locations.find((l) => l.id === id);
          if (found) onSelect(found);
        });
      });
    }
  };

  global.ParkEaseMap = ParkEaseMap;
})(window);
