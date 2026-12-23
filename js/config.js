/**
 * CargaMapa · Configuración global, ciudades, operadores y fuentes públicas
 */
(function (CM) {
  'use strict';

  const CITIES = [
    { id: 'Madrid', name: 'Madrid', lat: 40.4168, lng: -3.7038, zoom: 13, radiusKm: 8 },
    { id: 'Barcelona', name: 'Barcelona', lat: 41.3874, lng: 2.1686, zoom: 13, radiusKm: 8 },
    { id: 'Salamanca', name: 'Salamanca', lat: 40.9701, lng: -5.6635, zoom: 14, radiusKm: 7 },
    { id: 'Valencia', name: 'Valencia', lat: 39.4699, lng: -0.3763, zoom: 13, radiusKm: 8 },
    { id: 'Sevilla', name: 'Sevilla', lat: 37.3891, lng: -5.9845, zoom: 13, radiusKm: 8 },
    { id: 'Bilbao', name: 'Bilbao', lat: 43.2630, lng: -2.9350, zoom: 13, radiusKm: 8 },
    { id: 'Malaga', name: 'Málaga', lat: 36.7213, lng: -4.4214, zoom: 13, radiusKm: 8 }
  ];

  const OPERATOR_COLORS = {
    'Iberdrola': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    'Repsol Waylet': 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
    'Endesa X Way': 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
    'Zunder': 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
    'Tesla Supercharger': 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
    'Ionity': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300',
    'Wenea': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300',
    'Acciona Recarga': 'bg-lime-100 text-lime-800 dark:bg-lime-500/20 dark:text-lime-300',
    'Allego': 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
    'Mercadona': 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300',
    'Lidl': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/20 dark:text-yellow-300',
    'TotalEnergies': 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    'Powerdot': 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300',
    'Telpark': 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/20 dark:text-fuchsia-300',
    'Endolla Barcelona': 'bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-300',
    'EMT Madrid': 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
    'BP pulse': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
  };

  const OVERPASS_ENDPOINTS = [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  const DEFAULT_OCM_API_KEY = '3097f454-48bf-4c69-b184-f4635301b97e';

  const STORAGE_KEYS = {
    THEME: 'cargamapa_theme',
    FAVORITES: 'cargamapa_favs',
    BASEMAP: 'cargamapa_basemap',
    OCM_KEY: 'cargamapa_ocm_key',
    SOURCE_MODE: 'cargamapa_source_mode'
  };

  const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

  CM.config = {
    CITIES,
    OPERATOR_COLORS,
    OVERPASS_ENDPOINTS,
    DEFAULT_OCM_API_KEY,
    STORAGE_KEYS,
    CACHE_TTL_MS
  };
})(window.CargaMapa = window.CargaMapa || {});
