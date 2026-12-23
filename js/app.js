/**
 * CargaMapa · Punto de entrada ligero (eventos unificados, scroll infinito y arranque)
 */
(function (CM) {
  'use strict';

  function selectCity(cityId) {
    const city = CM.config.CITIES.find(c => c.id === cityId);
    if (!city) return;
    CM.ui.closeDetailPanel();
    CM.state.center = { lat: city.lat, lng: city.lng, label: city.name, radiusKm: city.radiusKm || 20 };
    CM.map.flyToArea(city.lat, city.lng, city.zoom, 0.8);
    CM.ui.renderCityPills();
    CM.api.loadStationsForArea(city.lat, city.lng, city.radiusKm || 20, false);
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

  function loadMoreStations() {
    CM.state.listLimit += CM.config.LIST_PAGE_SIZE;
    CM.ui.renderStationList();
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
    CM.ui.applyFiltersAndRender(false);

    if (CM.state.selectedId === id) {
      const s = CM.state.stations.find(x => x.id === id);
      if (s) CM.ui.renderDetailPanel({ ...s, meta: CM.utils.computeStationMeta(s) });
    }
  }

  function resetFilters() {
    CM.state.filters = {
      search: '', status: 'all', connector: 'all',
      minPower: 0, maxPrice: 1.00, sort: 'distance', favoritesOnly: false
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

  async function saveHybridAndLiveConfig() {
    const { STORAGE_KEYS } = CM.config;
    const state = CM.state;
    const val = id => (document.getElementById(id)?.value || '').trim();

    state.reveConfig.staticUrl = val('reveStaticUrlInput');
    state.reveConfig.authHeader = val('reveAuthHeaderInput');
    state.reveConfig.authValue = val('reveAuthValueInput');
    state.liveConfig.tomtomApiKey = val('tomtomApiKeyInput') || CM.config.DEFAULT_TOMTOM_API_KEY;
    state.liveConfig.afirDynamicUrl = val('afirDynamicUrlInput');
    const ocmKey = val('ocmApiKeyInput');
    if (ocmKey) state.ocmApiKey = ocmKey;
    state.includeOcmInHybrid = Boolean(document.getElementById('includeOcmCheckbox')?.checked);
    state.sourceMode = 'hybrid';
    state.isDemo = false;

    CM.saveSetting(STORAGE_KEYS.REVE_STATIC_URL, state.reveConfig.staticUrl);
    CM.saveSetting(STORAGE_KEYS.REVE_AUTH_HEADER, state.reveConfig.authHeader);
    CM.saveSetting(STORAGE_KEYS.REVE_AUTH_VALUE, state.reveConfig.authValue);
    CM.saveSetting(STORAGE_KEYS.TOMTOM_KEY, state.liveConfig.tomtomApiKey);
    CM.saveSetting(STORAGE_KEYS.AFIR_DYNAMIC_URL, state.liveConfig.afirDynamicUrl);
    if (ocmKey) CM.saveSetting(STORAGE_KEYS.OCM_KEY, ocmKey);
    CM.saveSetting(STORAGE_KEYS.INCLUDE_OCM_IN_HYBRID, state.includeOcmInHybrid ? 'true' : 'false');
    CM.saveSetting(STORAGE_KEYS.SOURCE_MODE, 'hybrid');

    CM.ui.closeApiModal();
    CM.ui.updateModeBadge();
    const ok = await CM.api.fetchHybridStaticChargers(state.center.lat, state.center.lng, state.center.radiusKm || 20, true);
    if (ok) CM.ui.showToast(`Modo híbrido activo (${state.stations.length} estaciones)`, 'success');
  }

  function handleReveFileUpload(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = CM.reveParser.parseOfficialPayload(String(reader.result || ''), CM.state.center.label);
        if (!parsed.length) throw new Error('Sin puntos válidos en el archivo.');
        CM.state.reveConfig.localStations = parsed;
        CM.state.reveConfig.localFileName = file.name;
        const badge = document.getElementById('reveLocalFileStatus');
        if (badge) badge.textContent = `Cargado: ${file.name} (${parsed.length})`;
        CM.ui.showToast(`Importados ${parsed.length} puntos oficiales`, 'success');
      } catch (err) {
        CM.ui.showToast(`Error: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  }

  async function activateOsmSource() {
    CM.state.sourceMode = 'osm';
    CM.state.isDemo = false;
    CM.saveSetting(CM.config.STORAGE_KEYS.SOURCE_MODE, 'osm');
    CM.ui.closeApiModal();
    CM.ui.updateModeBadge();
    await CM.api.fetchPublicOsmChargers(CM.state.center.lat, CM.state.center.lng, CM.state.center.radiusKm || 20, true);
  }

  async function activateOcmSource() {
    const key = (document.getElementById('ocmApiKeyInput')?.value || '').trim() || CM.config.DEFAULT_OCM_API_KEY;
    CM.state.ocmApiKey = key;
    CM.state.sourceMode = 'ocm';
    CM.state.isDemo = false;
    CM.saveSetting(CM.config.STORAGE_KEYS.OCM_KEY, key);
    CM.saveSetting(CM.config.STORAGE_KEYS.SOURCE_MODE, 'ocm');
    CM.ui.closeApiModal();
    CM.ui.updateModeBadge();
    await CM.api.fetchOpenChargeMapChargers(CM.state.center.lat, CM.state.center.lng, CM.state.center.radiusKm || 20, true);
  }

  async function connectRealApi() {
    const url = (document.getElementById('apiUrlInput')?.value || '').trim();
    if (!url) return CM.ui.showToast('Introduce una URL válida.', 'warning');
    await CM.api.fetchFromProxy({
      url,
      headerName: (document.getElementById('apiHeaderName')?.value || '').trim(),
      headerValue: (document.getElementById('apiHeaderValue')?.value || '').trim()
    });
  }

  function switchToDemoMode() {
    CM.api.abortPendingFetch();
    CM.ui.setLoadingState(false);
    CM.state.sourceMode = 'demo';
    CM.state.isDemo = true;
    CM.state.stations = CM.demo.buildSimulatedStations();
    document.getElementById('searchAreaBtn')?.classList.add('hidden');
    CM.ui.updateModeBadge();
    CM.ui.applyFiltersAndRender();
    CM.ui.closeApiModal();
    CM.ui.showToast('Modo demo local activado', 'info');
  }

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
    checkLiveAvailability: id => CM.live.checkStationLiveAvailability(id),
    geocodeCurrentSearch: () => CM.api.geocodeAndFly(CM.state.filters.search),
    selectCity,
    toggleFilters,
    setStatusFilter,
    setConnectorFilter,
    setPowerFilter,
    setSort,
    toggleFavoritesOnly,
    toggleFavorite,
    loadMoreStations,
    resetFilters,
    activateOsmSource,
    activateOcmSource,
    saveHybridAndLiveConfig,
    handleReveFileUpload,
    connectRealApi,
    switchToDemoMode
  });

  window.addEventListener('DOMContentLoaded', () => {
    CM.ui.initTheme();
    CM.map.initMap();
    CM.ui.renderCityPills();
    CM.ui.updateModeBadge();
    CM.ui.refreshIcons(); // Una sola pasada inicial sobre iconos estáticos de cabecera/modal

    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    const debouncedFilter = CM.utils.debounce(() => CM.ui.applyFiltersAndRender(), 120);

    searchInput?.addEventListener('input', e => {
      CM.state.filters.search = e.target.value;
      clearBtn?.classList.toggle('hidden', !e.target.value);
      debouncedFilter();
    });
    searchInput?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const val = e.target.value.trim();
        if (val.length >= 2) {
          searchInput.blur();
          CM.api.geocodeAndFly(val);
        }
      }
    });
    clearBtn?.addEventListener('click', () => {
      CM.ui.clearSearchInputs();
      CM.ui.applyFiltersAndRender();
    });

    // Scroll infinito ligero en el listado lateral
    const listEl = document.getElementById('stationList');
    listEl?.addEventListener('scroll', () => {
      if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 140) {
        if (CM.state.listLimit < CM.state.filtered.length) loadMoreStations();
      }
    }, { passive: true });

    document.getElementById('maxPriceSlider')?.addEventListener('input', e => {
      const val = Number(e.target.value);
      CM.state.filters.maxPrice = val;
      document.getElementById('maxPriceLabel').textContent = val >= 0.999 ? 'Sin límite' : `${val.toFixed(2)} €/kWh`;
      CM.ui.applyFiltersAndRender();
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        CM.ui.closeApiModal();
        CM.ui.closeDetailPanel();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024) {
        CM.ui.setMobileView('map');
      }
    });

    if (window.innerWidth < 1024) {
      CM.ui.setMobileView('map');
    }

    CM.ui.applyFiltersAndRender();
    CM.api.loadStationsForArea(CM.state.center.lat, CM.state.center.lng, CM.state.center.radiusKm || 24, false);
  });
})(window.CargaMapa = window.CargaMapa || {});
