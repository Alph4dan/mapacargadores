/**
 * CargaMapa · Controlador de Mapa Leaflet: capas públicas sin clave, marcadores y GPS
 */
(function (CM) {
  'use strict';

  let map = null;
  let baseLayersGroup = null;
  let markersLayer = null;
  let userMarker = null;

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
    try {
      localStorage.setItem(CM.config.STORAGE_KEYS.BASEMAP, mode);
    } catch {
      // Ignorar errores de almacenamiento
    }
    updateMapTiles();
  }

  function updateMapTiles() {
    if (!map) return;
    if (!baseLayersGroup) {
      baseLayersGroup = L.layerGroup().addTo(map);
    }
    baseLayersGroup.clearLayers();

    const isDark = document.documentElement.classList.contains('dark');
    const mapEl = document.getElementById('map');
    const mode = CM.state.basemap || 'esri';

    // Aplicar inversión oscura CSS en capas ráster claras (IGN / OSM) y tono azul profundo en Esri oscuro
    const needsCssDark = isDark && (mode === 'ign' || mode === 'osm');
    const needsDeepBlueTint = isDark && mode === 'esri';
    mapEl.classList.toggle('dark-raster-tiles', needsCssDark);
    mapEl.classList.toggle('deep-blue-dark-tiles', needsDeepBlueTint);

    if (mode === 'ign') {
      const ignLayer = L.tileLayer(
        'https://www.ign.es/wmts/ign-base?service=WMTS&request=GetTile&version=1.0.0&layer=IGNBaseTodo&style=default&format=image/jpeg&tileMatrixSet=GoogleMapsCompatible&tileMatrix={z}&tileRow={y}&tileCol={x}',
        {
          attribution: 'CC BY 4.0 <a href="https://www.ign.es" target="_blank">IGN España</a>',
          maxNativeZoom: 19,
          maxZoom: 19
        }
      );
      baseLayersGroup.addLayer(ignLayer);
    } else if (mode === 'osm') {
      let loadedCount = 0;
      let errorCount = 0;
      const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
        maxNativeZoom: 19,
        maxZoom: 19
      });
      osmLayer.on('tileload', () => { loadedCount++; });
      osmLayer.on('tileerror', () => {
        errorCount++;
        if (loadedCount === 0 && errorCount >= 4 && CM.state.basemap === 'osm') {
          CM.ui.showToast('OSM bloqueó carga directa local; cambiando a Callejero público.', 'info');
          setBasemap('esri');
        }
      });
      baseLayersGroup.addLayer(osmLayer);
    } else if (mode === 'satellite') {
      const imagery = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri &mdash; Esri, Maxar, Earthstar Geographics, IGN',
          maxNativeZoom: 19,
          maxZoom: 19
        }
      );
      const labels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxNativeZoom: 19,
          maxZoom: 19,
          pane: 'overlayPane'
        }
      );
      baseLayersGroup.addLayer(imagery);
      baseLayersGroup.addLayer(labels);
    } else {
      // 'esri' por defecto: servidor público sin API Key (compatible con file:// y https://)
      if (isDark) {
        const darkBase = L.tileLayer(
          'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap',
            maxNativeZoom: 16,
            maxZoom: 19
          }
        );
        const darkRef = L.tileLayer(
          'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
          {
            maxNativeZoom: 16,
            maxZoom: 19
          }
        );
        baseLayersGroup.addLayer(darkBase);
        baseLayersGroup.addLayer(darkRef);
      } else {
        const streetTopo = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri, HERE, Garmin, IGN, &copy; OpenStreetMap',
            maxNativeZoom: 19,
            maxZoom: 19
          }
        );
        baseLayersGroup.addLayer(streetTopo);
      }
    }

    updateBasemapButtonsUI();
  }

  function initMap() {
    const state = CM.state;
    map = L.map('map', { zoomControl: false }).setView([state.center.lat, state.center.lng], 13);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    updateMapTiles();
    markersLayer = L.layerGroup().addTo(map);

    map.on('moveend', () => {
      if (state.isLoading || (state.sourceMode !== 'osm' && state.sourceMode !== 'ocm')) return;
      if (!state.lastFetchedCenter) return;
      const c = map.getCenter();
      const movedKm = CM.utils.haversineKm(c.lat, c.lng, state.lastFetchedCenter.lat, state.lastFetchedCenter.lng);
      const btn = document.getElementById('searchAreaBtn');
      if (btn) {
        btn.classList.toggle('hidden', movedKm < 2.2);
        CM.ui.refreshIcons();
      }
    });
  }

  function renderMarkers() {
    if (!markersLayer) return;
    markersLayer.clearLayers();
    const state = CM.state;
    const { escapeHtml, formatMarkerLabel } = CM.utils;

    state.filtered.forEach(s => {
      const isSel = state.selectedId === s.id;
      const label = formatMarkerLabel(s);
      const html = `
        <div class="ev-marker-wrapper">
          <div class="ev-marker-pill ${isSel ? 'active-marker' : ''}">
            <span class="ev-marker-dot" style="background:${s.meta.markerBg}; box-shadow: 0 0 8px ${s.meta.markerBg};"></span>
            <span>${escapeHtml(label)}</span>
          </div>
        </div>`;

      const marker = L.marker([s.lat, s.lng], {
        icon: L.divIcon({
          className: '',
          html,
          iconSize: [74, 28],
          iconAnchor: [37, 14]
        }),
        zIndexOffset: isSel ? 1000 : 0
      });
      marker.on('click', () => CM.ui.selectStation(s.id, false));
      markersLayer.addLayer(marker);
    });
  }

  function flyToArea(lat, lng, zoom = 13, duration = 0.85) {
    if (!map) return;
    map.flyTo([lat, lng], zoom, { duration });
  }

  function focusStation(lat, lng) {
    if (!map) return;
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15), { duration: 0.7 });
  }

  function invalidateSize(delayMs = 0) {
    if (!map) return;
    if (delayMs > 0) {
      setTimeout(() => map.invalidateSize(), delayMs);
    } else {
      map.invalidateSize();
    }
  }

  function searchCurrentMapArea() {
    if (!map) return;
    const c = map.getCenter();
    const bounds = map.getBounds();
    const ne = bounds.getNorthEast();
    const radiusKm = Math.min(20, Math.max(3, CM.utils.haversineKm(c.lat, c.lng, ne.lat, ne.lng) * 0.75));
    CM.state.center = { lat: c.lat, lng: c.lng, label: 'Zona del mapa', radiusKm };
    document.getElementById('searchAreaBtn')?.classList.add('hidden');
    CM.ui.renderCityPills();
    CM.api.loadStationsForArea(c.lat, c.lng, radiusKm, false);
  }

  function useGeolocation() {
    if (!navigator.geolocation) {
      CM.ui.showToast('Tu navegador no soporta geolocalización.', 'warning');
      return;
    }
    CM.ui.showToast('Obteniendo tu ubicación actual...', 'info');
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        CM.state.userLocation = { lat, lng };
        CM.state.center = { lat, lng, label: 'Mi ubicación', radiusKm: 8 };

        if (userMarker && map) map.removeLayer(userMarker);
        if (map) {
          userMarker = L.marker([lat, lng], {
            icon: L.divIcon({
              className: '',
              html: '<div class="user-location-dot"></div>',
              iconSize: [16, 16],
              iconAnchor: [8, 8]
            })
          }).addTo(map);
          map.flyTo([lat, lng], 13, { duration: 1.0 });
        }

        CM.ui.renderCityPills();
        CM.api.loadStationsForArea(lat, lng, 8, false);
        CM.ui.showToast('Ubicación actualizada. Cargando puntos públicos cercanos.', 'success');
      },
      err => {
        let msg = 'No se pudo obtener tu ubicación.';
        if (err.code === 1) msg = 'Permiso de ubicación denegado. Usa los botones de ciudad.';
        CM.ui.showToast(msg, 'warning');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  CM.map = {
    initMap,
    updateMapTiles,
    setBasemap,
    renderMarkers,
    flyToArea,
    focusStation,
    invalidateSize,
    searchCurrentMapArea,
    useGeolocation
  };
})(window.CargaMapa = window.CargaMapa || {});
