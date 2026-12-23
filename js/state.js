/**
 * CargaMapa · Estado centralizado de la aplicación y persistencia local
 */
(function (CM) {
  'use strict';

  const { STORAGE_KEYS } = CM.config;

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  const state = {
    sourceMode: localStorage.getItem(STORAGE_KEYS.SOURCE_MODE) || 'ocm', // 'ocm' | 'osm' | 'custom' | 'demo'
    isDemo: false,
    isLoading: false,
    basemap: localStorage.getItem(STORAGE_KEYS.BASEMAP) || 'esri', // 'esri' | 'ign' | 'osm' | 'satellite'
    ocmApiKey: localStorage.getItem(STORAGE_KEYS.OCM_KEY) || CM.config.DEFAULT_OCM_API_KEY,
    apiConfig: { url: '', headerName: '', headerValue: '' },
    stations: [],
    filtered: [],
    selectedId: null,
    center: { lat: 40.4168, lng: -3.7038, label: 'Madrid', radiusKm: 8 },
    lastFetchedCenter: null,
    userLocation: null,
    favorites: loadJsonStorage(STORAGE_KEYS.FAVORITES, []),
    filters: {
      search: '',
      status: 'all', // 'all' | 'available'
      connector: 'all', // 'all' | 'CCS2' | 'Tipo 2' | 'CHAdeMO'
      minPower: 0,
      maxPrice: 1.00, // 1.00 = sin límite superior
      sort: 'distance', // 'distance' | 'price' | 'power'
      favoritesOnly: false
    },
    mobileView: 'list' // 'list' | 'map'
  };

  function saveFavorites() {
    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(state.favorites));
    } catch {
      // Ignorar errores de almacenamiento privado
    }
  }

  CM.state = state;
  CM.saveFavorites = saveFavorites;
})(window.CargaMapa = window.CargaMapa || {});
