/**
 * CargaMapa · Funciones auxiliares puras (distancias, formato, metadatos y debounce)
 */
(function (CM) {
  'use strict';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function buildBBox(lat, lng, radiusKm = 8) {
    const clampedR = Math.min(20, Math.max(2, radiusKm));
    const dLat = clampedR / 111.32;
    const dLng = clampedR / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    return [
      (lat - dLat).toFixed(4),
      (lng - dLng).toFixed(4),
      (lat + dLat).toFixed(4),
      (lng + dLng).toFixed(4)
    ].join(',');
  }

  function computeStationMeta(station) {
    const state = CM.state;
    const conns = station.connectors || [];
    const total = conns.length;
    const isPublicCensus = station.isCensus === true;

    const free = conns.filter(c => c.status === 'Libre' || c.status === 'Operativo' || c.status === 'Solo clientes').length;
    const customerOnly = conns.filter(c => c.status === 'Solo clientes').length;
    const broken = conns.filter(c => c.status === 'Averiado' || c.status === 'Fuera de servicio').length;
    const maxPowerKw = conns.reduce((m, c) => Math.max(m, Number(c.maxPowerKw) || 0), 0);

    let status = 'offline';
    let statusLabel = 'Sin servicio';
    let badgeText = 'Fuera de servicio';
    let badgeClass = 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300';
    let markerBg = '#64748b';

    if (total > 0 && broken < total) {
      if (isPublicCensus) {
        if (customerOnly > 0 && customerOnly === total) {
          status = 'partial';
          statusLabel = 'Solo clientes';
          badgeText = `${total} ${total === 1 ? 'toma' : 'tomas'} · Clientes`;
          badgeClass = 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
          markerBg = '#f59e0b';
        } else {
          status = 'available';
          statusLabel = 'Público';
          badgeText = `${total} ${total === 1 ? 'toma' : 'tomas'} · Operativo`;
          badgeClass = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300';
          markerBg = '#10b981';
        }
      } else {
        if (free === total) {
          status = 'available';
          statusLabel = 'Libre';
          badgeText = `${free}/${total} libres · Libre`;
          badgeClass = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300';
          markerBg = '#10b981';
        } else if (free > 0) {
          status = 'partial';
          statusLabel = 'Parcial';
          badgeText = `${free}/${total} libres · Parcial`;
          badgeClass = 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
          markerBg = '#f59e0b';
        } else {
          status = 'occupied';
          statusLabel = 'Ocupado';
          badgeText = `0/${total} libres · Ocupado`;
          badgeClass = 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300';
          markerBg = '#f43f5e';
        }
      }
    }

    const distanceKm = haversineKm(state.center.lat, state.center.lng, station.lat, station.lng);
    return { total, free, maxPowerKw, status, statusLabel, badgeText, badgeClass, markerBg, distanceKm };
  }

  function formatPrice(val, isEstimated = false) {
    const n = Number(val);
    if (n === 0) return 'Gratis';
    return `${isEstimated ? '~' : ''}€${n.toFixed(2)}`;
  }

  function formatMarkerLabel(station) {
    const n = Number(station.pricePerKwh);
    if (n === 0) return 'Gratis';
    if (CM.state.filters.sort === 'power' && station.meta?.maxPowerKw > 0) {
      return `${station.meta.maxPowerKw} kW`;
    }
    return `€${n.toFixed(2)}`;
  }

  function formatTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function debounce(fn, delayMs = 120) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delayMs);
    };
  }

  CM.utils = {
    escapeHtml,
    haversineKm,
    buildBBox,
    computeStationMeta,
    formatPrice,
    formatMarkerLabel,
    formatTime,
    debounce
  };
})(window.CargaMapa = window.CargaMapa || {});
