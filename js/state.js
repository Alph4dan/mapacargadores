/**
 * CargaMapa · Estado centralizado (Arquitectura Híbrida: REVE/NAP + OSM + Live AFIR/TomTom)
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

  function loadStringStorage(key, fallback = '') {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  const state = {
    // 'hybrid' (REVE/NAP + OSM + OCM opcional) | 'osm' | 'ocm' | 'custom' | 'demo'
    sourceMode: loadStringStorage(STORAGE_KEYS.SOURCE_MODE, 'hybrid'),
    isDemo: false,
    isLoading: false,
    basemap: loadStringStorage(STORAGE_KEYS.BASEMAP, 'esri'),
    ocmApiKey: loadStringStorage(STORAGE_KEYS.OCM_KEY) || CM.config.DEFAULT_OCM_API_KEY,
    includeOcmInHybrid: loadStringStorage(STORAGE_KEYS.INCLUDE_OCM_IN_HYBRID, 'true') !== 'false',

    // Feeds oficiales estáticos (REVE / NAP / datos.gob.es)
    reveConfig: {
      staticUrl: loadStringStorage(STORAGE_KEYS.REVE_STATIC_URL, ''),
      authHeader: loadStringStorage(STORAGE_KEYS.REVE_AUTH_HEADER, ''),
      authValue: loadStringStorage(STORAGE_KEYS.REVE_AUTH_VALUE, ''),
      localStations: [], // Cargadas desde fichero local .xml/.json/.geojson del NAP/REVE
      localFileName: ''
    },

    // Capa dinámica en vivo bajo demanda (AFIR DATEX II / OCPI o TomTom Free Tier)
    liveConfig: {
      afirDynamicUrl: loadStringStorage(STORAGE_KEYS.AFIR_DYNAMIC_URL, ''),
      tomtomApiKey: loadStringStorage(STORAGE_KEYS.TOMTOM_KEY) || CM.config.DEFAULT_TOMTOM_API_KEY
    },

    // Estado de disponibilidad en vivo por estación (id -> { updatedAt, provider, connectors })
    liveCheckingId: null,
    proxyAvailable: null, // Detectado automáticamente si se sirve con server/proxy.mjs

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
      maxPrice: 1.00,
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

  function saveSetting(storageKey, value) {
    try {
      localStorage.setItem(storageKey, String(value ?? ''));
    } catch {
      // Ignorar errores de almacenamiento privado
    }
  }

  CM.state = state;
  CM.saveFavorites = saveFavorites;
  CM.saveSetting = saveSetting;
})(window.CargaMapa = window.CargaMapa || {});
