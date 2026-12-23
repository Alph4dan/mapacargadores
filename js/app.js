/**
 * CargaMapa · Punto de entrada principal: eventos, acciones globales y arranque
 */
(function (CM) {
  'use strict';

  function selectCity(cityId) {
    const city = CM.config.CITIES.find(c => c.id === cityId);
    if (!city) return;
    CM.state.selectedId = null;
    document.getElementById('detailPanel')?.classList.add('hidden');
    CM.state.center = { lat: city.lat, lng: city.lng, label: city.name, radiusKm: city.radiusKm || 8 };
    CM.map.flyToArea(city.lat, city.lng, city.zoom, 0.85);
    CM.ui.renderCityPills();
    CM.api.loadStationsForArea(city.lat, city.lng, city.radiusKm || 8, false);
  }

  function toggleFilters() {
    document.getElementById('filterBar')?.classList.toggle('hidden');
  }

  function setStatusFilter(val) {
    CM.state.filters.status = val;
    CM.ui.applyFiltersAndRender();
  }

  function setConnectorFilter(val) {
    CM.state.filters.connector = val;
    CM.ui.applyFiltersAndRender();
  }

  function setPowerFilter(val) {
    CM.state.filters.minPower = Number(val);
    CM.ui.applyFiltersAndRender();
  }

  function setSort(val) {
    CM.state.filters.sort = val;
    CM.ui.applyFiltersAndRender();
  }

  function toggleFavoritesOnly() {
    CM.state.filters.favoritesOnly = !CM.state.filters.favoritesOnly;
    CM.ui.applyFiltersAndRender();
  }

  function toggleFavorite(id) {
    const favs = CM.state.favorites;
    const idx = favs.indexOf(id);
    if (idx === -1) {
      favs.push(id);
      CM.ui.showToast('Añadido a favoritos', 'success');
    } else {
      favs.splice(idx, 1);
      CM.ui.showToast('Eliminado de favoritos', 'info');
    }
    CM.saveFavorites();
    CM.ui.applyFiltersAndRender();

    if (CM.state.selectedId === id) {
      const s = CM.state.stations
        .map(x => ({ ...x, meta: CM.utils.computeStationMeta(x) }))
        .find(x => x.id === id);
      if (s) CM.ui.renderDetailPanel(s);
      CM.ui.refreshIcons();
    }
  }

  function resetFilters() {
    CM.state.filters = {
      search: '',
      status: 'all',
      connector: 'all',
      minPower: 0,
      maxPrice: 1.00,
      sort: 'distance',
      favoritesOnly: false
    };
    CM.ui.clearSearchInputs();
    const slider = document.getElementById('maxPriceSlider');
    const label = document.getElementById('maxPriceLabel');
    const sortSel = document.getElementById('sortSelect');
    if (slider) slider.value = '1.00';
    if (label) label.textContent = 'Sin límite';
    if (sortSel) sortSel.value = 'distance';
    CM.ui.applyFiltersAndRender();
  }

  function persistSourceMode(mode) {
    CM.saveSetting(CM.config.STORAGE_KEYS.SOURCE_MODE, mode);
  }

  async function saveHybridAndLiveConfig() {
    const { STORAGE_KEYS } = CM.config;
    const state = CM.state;

    const reveUrl = (document.getElementById('reveStaticUrlInput')?.value || '').trim();
    const reveHeader = (document.getElementById('reveAuthHeaderInput')?.value || '').trim();
    const reveVal = (document.getElementById('reveAuthValueInput')?.value || '').trim();
    const tomtomKey = (document.getElementById('tomtomApiKeyInput')?.value || '').trim();
    const afirUrl = (document.getElementById('afirDynamicUrlInput')?.value || '').trim();
    const ocmKey = (document.getElementById('ocmApiKeyInput')?.value || '').trim();
    const includeOcm = Boolean(document.getElementById('includeOcmCheckbox')?.checked);

    state.reveConfig.staticUrl = reveUrl;
    state.reveConfig.authHeader = reveHeader;
    state.reveConfig.authValue = reveVal;
    state.liveConfig.tomtomApiKey = tomtomKey;
    state.liveConfig.afirDynamicUrl = afirUrl;
    if (ocmKey) state.ocmApiKey = ocmKey;
    state.includeOcmInHybrid = includeOcm;
    state.sourceMode = 'hybrid';
    state.isDemo = false;

    CM.saveSetting(STORAGE_KEYS.REVE_STATIC_URL, reveUrl);
    CM.saveSetting(STORAGE_KEYS.REVE_AUTH_HEADER, reveHeader);
    CM.saveSetting(STORAGE_KEYS.REVE_AUTH_VALUE, reveVal);
    CM.saveSetting(STORAGE_KEYS.TOMTOM_KEY, tomtomKey);
    CM.saveSetting(STORAGE_KEYS.AFIR_DYNAMIC_URL, afirUrl);
    if (ocmKey) CM.saveSetting(STORAGE_KEYS.OCM_KEY, ocmKey);
    CM.saveSetting(STORAGE_KEYS.INCLUDE_OCM_IN_HYBRID, includeOcm ? 'true' : 'false');
    persistSourceMode('hybrid');

    CM.ui.closeApiModal();
    CM.ui.updateModeBadge();
    const ok = await CM.api.fetchHybridStaticChargers(state.center.lat, state.center.lng, state.center.radiusKm || 8, true);
    if (ok) {
      CM.ui.showToast(`Modo híbrido activo (${state.stations.length} estaciones fusionadas)`, 'success');
    }
  }

  function handleReveFileUpload(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = CM.reveParser.parseOfficialPayload(String(reader.result || ''), CM.state.center.label);
        if (!parsed.length) throw new Error('No se encontraron puntos con coordenadas válidas en el archivo.');
        CM.state.reveConfig.localStations = parsed;
        CM.state.reveConfig.localFileName = file.name;
        const badge = document.getElementById('reveLocalFileStatus');
        if (badge) badge.textContent = `Cargado: ${file.name} (${parsed.length} puntos oficiales)`;
        CM.ui.showToast(`Importados ${parsed.length} cargadores oficiales desde ${file.name}`, 'success');
      } catch (err) {
        CM.ui.showToast(`Error leyendo feed oficial: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  }

  function checkLiveAvailability(stationId) {
    CM.live.checkStationLiveAvailability(stationId);
  }

  async function activateOsmSource() {
    CM.state.sourceMode = 'osm';
    CM.state.isDemo = false;
    persistSourceMode('osm');
    CM.ui.closeApiModal();
    CM.ui.updateModeBadge();
    await CM.api.fetchPublicOsmChargers(CM.state.center.lat, CM.state.center.lng, CM.state.center.radiusKm || 8, true);
    CM.ui.showToast('Modo OpenStreetMap (Overpass) activado', 'success');
  }

  async function activateOcmSource() {
    const key = document.getElementById('ocmApiKeyInput').value.trim() || CM.config.DEFAULT_OCM_API_KEY;
    CM.state.ocmApiKey = key;
    CM.state.sourceMode = 'ocm';
    CM.state.isDemo = false;
    CM.saveSetting(CM.config.STORAGE_KEYS.OCM_KEY, key);
    persistSourceMode('ocm');

    const btn = document.getElementById('connectOcmBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Conectando...';
    }
    const ok = await CM.api.fetchOpenChargeMapChargers(CM.state.center.lat, CM.state.center.lng, 10, true);
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Solo OCM';
    }
    if (ok) {
      CM.ui.closeApiModal();
      CM.ui.showToast(`Open Charge Map activo: ${CM.state.stations.length} estaciones.`, 'success');
    }
  }

  async function connectRealApi() {
    const url = document.getElementById('apiUrlInput').value.trim();
    const headerName = document.getElementById('apiHeaderName').value.trim();
    const headerValue = document.getElementById('apiHeaderValue').value.trim();
    if (!url) {
      CM.ui.showToast('Introduce la URL de tu endpoint JSON.', 'warning');
      return;
    }
    const btn = document.getElementById('connectApiBtn');
    btn.disabled = true;
    btn.textContent = 'Conectando...';
    await CM.api.fetchFromProxy({ url, headerName, headerValue });
    btn.disabled = false;
    btn.textContent = 'Cargar JSON personalizado';
  }

  function switchToDemoMode() {
    CM.api.abortPendingFetch();
    CM.ui.setLoadingState(false);
    CM.state.sourceMode = 'demo';
    CM.state.isDemo = true;
    CM.state.apiConfig = { url: '', headerName: '', headerValue: '' };
    CM.state.stations = CM.demo.buildSimulatedStations();
    document.getElementById('searchAreaBtn')?.classList.add('hidden');
    CM.ui.updateModeBadge();
    CM.ui.applyFiltersAndRender();
    CM.ui.closeApiModal();
    CM.ui.showToast('Modo demo local activado (datos simulados).', 'info');
  }

  function geocodeCurrentSearch() {
    CM.api.geocodeAndFly(CM.state.filters.search);
  }

  function bindSearchInputs() {
    const desktop = document.getElementById('searchInputDesktop');
    const mobile = document.getElementById('searchInputMobile');
    const clearD = document.getElementById('clearSearchDesktop');
    const clearM = document.getElementById('clearSearchMobile');

    const debouncedRender = CM.utils.debounce(() => CM.ui.applyFiltersAndRender(), 110);

    const sync = (val, immediate = false) => {
      CM.state.filters.search = val;
      desktop.value = val;
      mobile.value = val;
      clearD.classList.toggle('hidden', !val);
      clearM.classList.toggle('hidden', !val);
      if (immediate) CM.ui.applyFiltersAndRender();
      else debouncedRender();
    };

    const handleEnter = (e) => {
      if (e.key === 'Enter') {
        const val = e.target.value.trim();
        if (val && (CM.state.filtered.length === 0 || val.length >= 3)) {
          CM.api.geocodeAndFly(val);
        }
      }
    };

    desktop.addEventListener('input', e => sync(e.target.value));
    mobile.addEventListener('input', e => sync(e.target.value));
    desktop.addEventListener('keydown', handleEnter);
    mobile.addEventListener('keydown', handleEnter);
    clearD.addEventListener('click', () => sync('', true));
    clearM.addEventListener('click', () => sync('', true));
  }

  // Exponer manejadores invocados desde atributos onclick del HTML
  Object.assign(window, {
    toggleTheme: CM.ui.toggleTheme,
    openApiModal: CM.ui.openApiModal,
    closeApiModal: CM.ui.closeApiModal,
    refreshStations: CM.api.refreshStations,
    useGeolocation: CM.map.useGeolocation,
    setBasemap: CM.map.setBasemap,
    searchCurrentMapArea: CM.map.searchCurrentMapArea,
    selectStation: CM.ui.selectStation,
    closeDetailPanel: CM.ui.closeDetailPanel,
    toggleMobileView: CM.ui.toggleMobileView,
    selectCity,
    toggleFilters,
    setStatusFilter,
    setConnectorFilter,
    setPowerFilter,
    setSort,
    toggleFavoritesOnly,
    toggleFavorite,
    resetFilters,
    activateOsmSource,
    activateOcmSource,
    saveHybridAndLiveConfig,
    handleReveFileUpload,
    checkLiveAvailability,
    connectRealApi,
    switchToDemoMode,
    geocodeCurrentSearch
  });

  window.addEventListener('DOMContentLoaded', () => {
    CM.ui.initTheme();
    CM.map.initMap();
    CM.ui.renderCityPills();
    bindSearchInputs();
    CM.ui.updateModeBadge();

    const priceSlider = document.getElementById('maxPriceSlider');
    priceSlider.addEventListener('input', e => {
      const val = Number(e.target.value);
      CM.state.filters.maxPrice = val;
      document.getElementById('maxPriceLabel').textContent = val >= 0.999 ? 'Sin límite' : `${val.toFixed(2)} €/kWh`;
      CM.ui.applyFiltersAndRender();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024) {
        document.getElementById('sidebarPanel')?.classList.remove('hidden');
        document.getElementById('mapOverlays')?.classList.remove('hidden');
        CM.map.invalidateSize();
      }
    });

    if (window.innerWidth < 1024) {
      CM.ui.setMobileView('list');
    }

    CM.ui.applyFiltersAndRender();
    CM.api.loadStationsForArea(CM.state.center.lat, CM.state.center.lng, CM.state.center.radiusKm || 8, false);
  });
})(window.CargaMapa = window.CargaMapa || {});
