/**
 * CargaMapa · Configuración global, áreas metropolitanas y fuentes públicas
 */
(function (CM) {
  'use strict';

  // Radios metropolitanos amplios para cubrir tanto el centro como todo el extraradio
  const CITIES = [
    { id: 'Madrid', name: 'Madrid', lat: 40.4168, lng: -3.7038, zoom: 11, radiusKm: 24 },
    { id: 'Barcelona', name: 'Barcelona', lat: 41.3874, lng: 2.1686, zoom: 11, radiusKm: 22 },
    { id: 'Valencia', name: 'Valencia', lat: 39.4699, lng: -0.3763, zoom: 12, radiusKm: 18 },
    { id: 'Sevilla', name: 'Sevilla', lat: 37.3891, lng: -5.9845, zoom: 12, radiusKm: 18 },
    { id: 'Bilbao', name: 'Bilbao', lat: 43.2630, lng: -2.9350, zoom: 12, radiusKm: 18 },
    { id: 'Malaga', name: 'Málaga', lat: 36.7213, lng: -4.4214, zoom: 12, radiusKm: 18 },
    { id: 'Salamanca', name: 'Salamanca', lat: 40.9701, lng: -5.6635, zoom: 13, radiusKm: 12 }
  ];

  const OPERATOR_COLORS = {
    'Iberdrola': 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25',
    'Repsol Waylet': 'bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25',
    'Endesa X Way': 'bg-sky-500/15 text-sky-700 dark:text-sky-200 border border-sky-400/25',
    'Zunder': 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-400/25',
    'Tesla Supercharger': 'bg-rose-500/15 text-rose-700 dark:text-rose-200 border border-rose-400/25',
    'Ionity': 'bg-blue-500/15 text-blue-700 dark:text-blue-200 border border-blue-400/25',
    'Wenea': 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 border border-cyan-400/25',
    'Acciona Recarga': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 border border-emerald-400/25',
    'Allego': 'bg-sky-500/15 text-sky-700 dark:text-sky-200 border border-sky-400/25',
    'Mercadona': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 border border-emerald-400/25',
    'Lidl': 'bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25',
    'TotalEnergies': 'bg-orange-500/15 text-orange-700 dark:text-orange-200 border border-orange-400/25',
    'Powerdot': 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25',
    'Telpark': 'bg-violet-500/15 text-violet-700 dark:text-violet-200 border border-violet-400/25',
    'Endolla Barcelona': 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 border border-indigo-400/25',
    'EMT Madrid': 'bg-blue-500/15 text-blue-700 dark:text-blue-200 border border-blue-400/25',
    'BP pulse': 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25'
  };

  const OVERPASS_ENDPOINTS = [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  const DEFAULT_OCM_API_KEY = '3097f454-48bf-4c69-b184-f4635301b97e';
  const DEFAULT_TOMTOM_API_KEY = 'DWyB4OPIwlMynk0n2Sqnhca8LN0L5tbr';

  const STORAGE_KEYS = {
    THEME: 'cargamapa_theme',
    FAVORITES: 'cargamapa_favs',
    BASEMAP: 'cargamapa_basemap',
    OCM_KEY: 'cargamapa_ocm_key',
    SOURCE_MODE: 'cargamapa_source_mode',
    REVE_STATIC_URL: 'cargamapa_reve_static_url',
    REVE_AUTH_HEADER: 'cargamapa_reve_auth_header',
    REVE_AUTH_VALUE: 'cargamapa_reve_auth_value',
    AFIR_DYNAMIC_URL: 'cargamapa_afir_dynamic_url',
    TOMTOM_KEY: 'cargamapa_tomtom_key',
    INCLUDE_OCM_IN_HYBRID: 'cargamapa_hybrid_ocm'
  };

  CM.config = {
    CITIES,
    OPERATOR_COLORS,
    OVERPASS_ENDPOINTS,
    DEFAULT_OCM_API_KEY,
    DEFAULT_TOMTOM_API_KEY,
    STORAGE_KEYS,
    CACHE_TTL_MS: 5 * 60 * 1000,
    LIVE_CACHE_TTL_MS: 90 * 1000,
    MAX_POOL_STATIONS: 1800,
    LIST_PAGE_SIZE: 50
  };
})(window.CargaMapa = window.CargaMapa || {});
