/**
 * CargaMapa · Controlador de Mapa Optimizado:
 *   - Carga automática de extraradio al mover/hacer zoom en el mapa
 *   - Culling de viewport + clustering ligero en cristal para cientos de estaciones a 60fps
 */
(function (CM) {
  'use strict';

  let map = null;
  let baseLayersGroup = null;
  let markersLayer = null;
  let userMarker = null;
  let suppressNextAutoMove = false;

  function updateBasemapButtonsUI() {
    document.querySelectorAll('.basemap-btn').forEach(btn => {
      const active = btn.dataset.basemap === CM.state.basemap;
      btn.className = `basemap-btn px-2.5 py-1 rounded-full transition ${
        active
          ? 'glass-btn-primary text-white'
          : 'text-slate-600 dark:text-slate-300 hover:bg-white/20 dark:hover:bg-white/10'
      }`;
    });
  }

  function setBasemap(mode) {
    CM.state.basemap = mode;
    CM.saveSetting(CM.config.STORAGE_KEYS.BASEMAP, mode);
    updateMapTiles();
  }

  function updateMapTiles() {
    if (!map) return;
    if (!baseLayersGroup) baseLayersGroup = L.layerGroup().addTo(map);
    baseLayersGroup.clearLayers();

    const isDark = document.documentElement.classList.contains('dark');
    const mapEl = document.getElementById('map');
    const mode = CM.state.basemap || 'esri';

    mapEl.classList.toggle('dark-raster-tiles', isDark && (mode === 'ign' || mode === 'osm'));
    mapEl.classList.toggle('deep-blue-dark-tiles', isDark && mode === 'esri');

    if (mode === 'ign') {
      baseLayersGroup.addLayer(L.tileLayer(
        'https://www.ign.es/wmts/ign-base?service=WMTS&request=GetTile&version=1.0.0&layer=IGNBaseTodo&style=default&format=image/jpeg&tileMatrixSet=GoogleMapsCompatible&tileMatrix={z}&tileRow={y}&tileCol={x}',
        { attribution: 'CC BY 4.0 <a href="https://www.ign.es" target="_blank">IGN</a>', maxNativeZoom: 19, maxZoom: 19 }
      ));
    } else if (mode === 'osm') {
      let loaded = 0, errors = 0;
      const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap', maxNativeZoom: 19, maxZoom: 19
      });
      osmLayer.on('tileload', () => { loaded++; });
      osmLayer.on('tileerror', () => {
        if (loaded === 0 && ++errors >= 4 && CM.state.basemap === 'osm') setBasemap('esri');
      });
      baseLayersGroup.addLayer(osmLayer);
    } else if (mode === 'satellite') {
      baseLayersGroup.addLayer(L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: '&copy; Esri, IGN', maxNativeZoom: 19, maxZoom: 19 }
      ));
      baseLayersGroup.addLayer(L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { maxNativeZoom: 19, maxZoom: 19, pane: 'overlayPane' }
      ));
    } else if (isDark) {
      baseLayersGroup.addLayer(L.tileLayer(
        'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { attribution: '&copy; Esri, &copy; OSM', maxNativeZoom: 16, maxZoom: 19 }
      ));
      baseLayersGroup.addLayer(L.tileLayer(
        'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxNativeZoom: 16, maxZoom: 19 }
      ));
    } else {
      baseLayersGroup.addLayer(L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: '&copy; Esri, IGN, &copy; OSM', maxNativeZoom: 19, maxZoom: 19 }
      ));
    }

    updateBasemapButtonsUI();
  }

  function getCurrentBox() {
    if (!map) return null;
    const b = map.getBounds().pad(0.08);
    return {
      s: +b.getSouth().toFixed(4),
      w: +b.getWest().toFixed(4),
      n: +b.getNorth().toFixed(4),
      e: +b.getEast().toFixed(4)
    };
  }

  function isViewportUncovered(box, prev) {
    if (!prev) return true;
    const latMargin = (prev.n - prev.s) * 0.14;
    const lngMargin = (prev.e - prev.w) * 0.14;
    return (
      box.s < prev.s - latMargin ||
      box.n > prev.n + latMargin ||
      box.w < prev.w - lngMargin ||
      box.e > prev.e + lngMargin
    );
  }

  function initMap() {
    const state = CM.state;
    const initialCity = CM.config.CITIES[0];
    map = L.map('map', {
      zoomControl: false,
      preferCanvas: true
    }).setView([state.center.lat, state.center.lng], initialCity?.zoom || 11);

    // En escritorio mostramos +/- abajo a la derecha; en móvil táctil se usa pellizco nativo sin tapar botones
    if (window.innerWidth >= 640) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
    }

    updateMapTiles();
    markersLayer = L.layerGroup().addTo(map);

    const onViewportSettled = CM.utils.debounce(() => {
      if (!map) return;
      renderMarkers(); // Refrescar clustering y culling del viewport actual

      if (suppressNextAutoMove) {
        suppressNextAutoMove = false;
        return;
      }
      if (state.isLoading || !['hybrid', 'osm', 'ocm'].includes(state.sourceMode)) return;

      const zoom = map.getZoom();
      const c = map.getCenter();
      const box = getCurrentBox();
      const btn = document.getElementById('searchAreaBtn');

      // Actualizar centro de referencia al desplazar el mapa (>2.5 km) para ordenar distancias respecto a la zona vista
      const movedFromCenter = CM.utils.haversineKm(c.lat, c.lng, state.center.lat, state.center.lng);
      if (movedFromCenter > 2.5) {
        const matchedCity = CM.config.CITIES.find(ct => CM.utils.haversineKm(c.lat, c.lng, ct.lat, ct.lng) < 5);
        state.center = {
          lat: c.lat,
          lng: c.lng,
          label: matchedCity ? matchedCity.name : 'Zona visible',
          radiusKm: state.center.radiusKm || 18
        };
        CM.ui.renderCityPills();
      }

      if (!isViewportUncovered(box, state.lastFetchedBBox)) {
        btn?.classList.add('hidden');
        if (movedFromCenter > 2.5) CM.ui.applyFiltersAndRender();
        return;
      }

      // A nivel metropolitano/barrio (zoom >= 10), cargamos el extraradio automáticamente sin obligar a pulsar botón
      if (zoom >= 10) {
        btn?.classList.add('hidden');
        CM.api.loadViewportBounds(box, false);
      } else {
        btn?.classList.remove('hidden');
      }
    }, 380);

    map.on('moveend', onViewportSettled);
  }

  /**
   * Renderizado rápido con culling de pantalla y clustering espacial ligero a zooms amplios (<= 12)
   */
  function renderMarkers() {
    if (!markersLayer || !map) return;
    markersLayer.clearLayers();

    const state = CM.state;
    const zoom = map.getZoom();
    const viewBounds = map.getBounds().pad(0.18);
    const { escapeHtml, formatMarkerLabel } = CM.utils;

    const visible = [];
    for (let i = 0; i < state.filtered.length; i++) {
      const s = state.filtered[i];
      if (viewBounds.contains([s.lat, s.lng]) || s.id === state.selectedId) {
        visible.push(s);
      }
    }

    // Clustering ligero cuando hay muchas estaciones a vista metropolitana (zoom <= 12)
    const shouldCluster = zoom <= 12 && visible.length > 55;
    if (!shouldCluster) {
      for (let i = 0; i < visible.length; i++) {
        addSingleMarker(visible[i], escapeHtml, formatMarkerLabel);
      }
      return;
    }

    const cellPx = zoom <= 10 ? 58 : 46;
    const buckets = new Map();

    for (let i = 0; i < visible.length; i++) {
      const s = visible[i];
      if (s.id === state.selectedId) {
        addSingleMarker(s, escapeHtml, formatMarkerLabel);
        continue;
      }
      const pt = map.latLngToContainerPoint([s.lat, s.lng]);
      const key = `${Math.floor(pt.x / cellPx)},${Math.floor(pt.y / cellPx)}`;
      const b = buckets.get(key);
      if (b) {
        b.items.push(s);
        b.sumLat += s.lat;
        b.sumLng += s.lng;
        if (s.meta.free > 0) b.hasActive = true;
      } else {
        buckets.set(key, { items: [s], sumLat: s.lat, sumLng: s.lng, hasActive: s.meta.free > 0 });
      }
    }

    buckets.forEach(b => {
      if (b.items.length === 1) {
        addSingleMarker(b.items[0], escapeHtml, formatMarkerLabel);
        return;
      }
      const count = b.items.length;
      const lat = b.sumLat / count;
      const lng = b.sumLng / count;
      const dotColor = b.hasActive ? '#38bdf8' : '#94a3b8';
      const html = `
        <div class="ev-marker-wrapper">
          <div class="ev-marker-pill ev-cluster-pill">
            <span class="ev-marker-dot" style="background:${dotColor}; box-shadow:0 0 8px ${dotColor};"></span>
            <span>${count}</span>
          </div>
        </div>`;
      const marker = L.marker([lat, lng], {
        icon: L.divIcon({ className: '', html, iconSize: [54, 28], iconAnchor: [27, 14] }),
        zIndexOffset: 200
      });
      marker.on('click', () => {
        map.flyTo([lat, lng], Math.min(15, zoom + 2), { duration: 0.55 });
      });
      markersLayer.addLayer(marker);
    });
  }

  function addSingleMarker(s, escapeHtml, formatMarkerLabel) {
    const isSel = CM.state.selectedId === s.id;
    const label = formatMarkerLabel(s);
    const html = `
      <div class="ev-marker-wrapper">
        <div class="ev-marker-pill ${isSel ? 'active-marker' : ''}">
          <span class="ev-marker-dot" style="background:${s.meta.markerBg}; box-shadow:0 0 8px ${s.meta.markerBg};"></span>
          <span>${escapeHtml(label)}</span>
        </div>
      </div>`;

    const marker = L.marker([s.lat, s.lng], {
      icon: L.divIcon({ className: '', html, iconSize: [72, 28], iconAnchor: [36, 14] }),
      zIndexOffset: isSel ? 1000 : 0
    });
    marker.on('click', () => CM.ui.selectStation(s.id, false));
    markersLayer.addLayer(marker);
  }

  function flyToArea(lat, lng, zoom = 11, duration = 0.8) {
    if (!map) return;
    suppressNextAutoMove = true;
    map.flyTo([lat, lng], zoom, { duration });
  }

  function focusStation(lat, lng) {
    if (!map) return;
    suppressNextAutoMove = true;
    // En móvil desplazamos ligeramente el centro hacia abajo para que el bottom-sheet no tape el marcador
    const targetZoom = Math.max(map.getZoom(), 15);
    if (window.innerWidth < 640) {
      const pt = map.project([lat, lng], targetZoom);
      pt.y += 95;
      const offsetLatLng = map.unproject(pt, targetZoom);
      map.flyTo(offsetLatLng, targetZoom, { duration: 0.6 });
    } else {
      map.flyTo([lat, lng], targetZoom, { duration: 0.65 });
    }
  }

  function invalidateSize(delayMs = 0) {
    if (!map) return;
    if (delayMs > 0) setTimeout(() => map.invalidateSize(), delayMs);
    else map.invalidateSize();
  }

  function searchCurrentMapArea() {
    if (!map) return;
    const c = map.getCenter();
    const box = getCurrentBox();
    CM.state.center = { lat: c.lat, lng: c.lng, label: 'Zona visible', radiusKm: 20 };
    document.getElementById('searchAreaBtn')?.classList.add('hidden');
    CM.ui.renderCityPills();
    CM.api.loadViewportBounds(box, false);
  }

  function useGeolocation() {
    if (!navigator.geolocation) {
      CM.ui.showToast('Tu navegador no soporta geolocalización.', 'warning');
      return;
    }
    CM.ui.showToast('Localizando...', 'info');
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        CM.state.userLocation = { lat, lng };
        CM.state.center = { lat, lng, label: 'Cerca de mí', radiusKm: 14 };

        if (userMarker && map) map.removeLayer(userMarker);
        if (map) {
          userMarker = L.marker([lat, lng], {
            icon: L.divIcon({ className: '', html: '<div class="user-location-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] })
          }).addTo(map);
          if (window.innerWidth < 1024) CM.ui.setMobileView('map');
          flyToArea(lat, lng, 13, 0.9);
        }

        CM.ui.renderCityPills();
        CM.api.loadStationsForArea(lat, lng, 14, false);
        CM.ui.showToast('Mostrando estaciones cercanas', 'success');
      },
      err => {
        CM.ui.showToast(err.code === 1 ? 'Permiso de ubicación denegado.' : 'No se pudo obtener tu ubicación.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  CM.map = {
    initMap,
    updateMapTiles,
    setBasemap,
    renderMarkers,
    getCurrentBox,
    flyToArea,
    focusStation,
    invalidateSize,
    searchCurrentMapArea,
    useGeolocation
  };
})(window.CargaMapa = window.CargaMapa || {});
