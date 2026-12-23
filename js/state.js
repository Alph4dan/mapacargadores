/**
 * CargaMapa · Estado centralizado ligero
 */
(function (CM) {
  'use strict';

  const { STORAGE_KEYS } = CM.config;

  const getStr = (k, fb = '') => {
    try { return localStorage.getItem(k) ?? fb; } catch { return fb; }
  };
  const getJson = (k, fb) => {
    try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return fb; }
  };

  CM.state = {
    sourceMode: getStr(STORAGE_KEYS.SOURCE_MODE, 'hybrid'),
    isDemo: false,
    isLoading: false,
    basemap: getStr(STORAGE_KEYS.BASEMAP, 'esri'),
    ocmApiKey: getStr(STORAGE_KEYS.OCM_KEY) || CM.config.DEFAULT_OCM_API_KEY,
    includeOcmInHybrid: getStr(STORAGE_KEYS.INCLUDE_OCM_IN_HYBRID, 'true') !== 'false',
    reveConfig: {
      staticUrl: getStr(STORAGE_KEYS.REVE_STATIC_URL),
      authHeader: getStr(STORAGE_KEYS.REVE_AUTH_HEADER),
      authValue: getStr(STORAGE_KEYS.REVE_AUTH_VALUE),
      localStations: [],
      localFileName: ''
    },
    liveConfig: {
      afirDynamicUrl: getStr(STORAGE_KEYS.AFIR_DYNAMIC_URL),
      tomtomApiKey: getStr(STORAGE_KEYS.TOMTOM_KEY) || CM.config.DEFAULT_TOMTOM_API_KEY
    },
    liveCheckingId: null,
    proxyAvailable: null,
    apiConfig: { url: '', headerName: '', headerValue: '' },
    stations: [],
    filtered: [],
    listLimit: CM.config.LIST_PAGE_SIZE,
    selectedId: null,
    center: { lat: 40.4168, lng: -3.7038, label: 'Madrid', radiusKm: 24 },
    lastFetchedBBox: null,
    lastFetchedCenter: null,
    userLocation: null,
    favorites: getJson(STORAGE_KEYS.FAVORITES, []),
    filters: {
      search: '',
      status: 'all',
      connector: 'all',
      minPower: 0,
      maxPrice: 1.00,
      sort: 'distance',
      favoritesOnly: false
    },
    mobileView: 'map' // En móvil priorizamos mostrar el mapa interactivo de entrada
  };

  CM.saveFavorites = () => {
    try { localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(CM.state.favorites)); } catch {}
  };
  CM.saveSetting = (k, v) => {
    try { localStorage.setItem(k, String(v ?? '')); } catch {}
  };
})(window.CargaMapa = window.CargaMapa || {});
