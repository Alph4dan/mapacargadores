/**
 * CargaMapa · Utilidades ligeras (geometría, bounding boxes, metadatos y formato)
 */
(function (CM) {
  'use strict';

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = str => String(str ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);

  function haversineKm(lat1, lon1, lat2, lon2) {
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function buildBBoxObj(lat, lng, radiusKm = 18) {
    const r = Math.min(35, Math.max(3, radiusKm));
    const dLat = r / 111.32;
    const dLng = r / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    return {
      s: +(lat - dLat).toFixed(4),
      w: +(lng - dLng).toFixed(4),
      n: +(lat + dLat).toFixed(4),
      e: +(lng + dLng).toFixed(4)
    };
  }

  function buildBBox(lat, lng, radiusKm = 18) {
    const b = buildBBoxObj(lat, lng, radiusKm);
    return `${b.s},${b.w},${b.n},${b.e}`;
  }

  function computeStationMeta(station) {
    const conns = station.connectors || [];
    const total = conns.length;
    let free = 0, customerOnly = 0, broken = 0, maxPowerKw = 0;

    for (let i = 0; i < total; i++) {
      const c = conns[i];
      const st = c.status;
      if (st === 'Libre' || st === 'Operativo' || st === 'Solo clientes') free++;
      if (st === 'Solo clientes') customerOnly++;
      if (st === 'Averiado' || st === 'Fuera de servicio') broken++;
      const kw = Number(c.maxPowerKw) || 0;
      if (kw > maxPowerKw) maxPowerKw = kw;
    }

    let status = 'offline', badgeText = 'Inactivo', markerBg = '#94a3b8';
    let badgeClass = 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/25';

    if (total > 0 && broken < total) {
      if (station.isCensus) {
        if (customerOnly > 0 && customerOnly === total) {
          status = 'partial';
          badgeText = `${total} ${total === 1 ? 'toma' : 'tomas'} · Clientes`;
          badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25';
          markerBg = '#fbbf24';
        } else {
          status = 'available';
          badgeText = `${total} ${total === 1 ? 'toma' : 'tomas'} · Activo`;
          badgeClass = 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25';
          markerBg = '#2dd4bf';
        }
      } else if (free === total) {
        status = 'available';
        badgeText = `${free}/${total} libres`;
        badgeClass = 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25';
        markerBg = '#2dd4bf';
      } else if (free > 0) {
        status = 'partial';
        badgeText = `${free}/${total} libres`;
        badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25';
        markerBg = '#fbbf24';
      } else {
        status = 'occupied';
        badgeText = `0/${total} libres`;
        badgeClass = 'bg-rose-500/15 text-rose-700 dark:text-rose-200 border border-rose-400/25';
        markerBg = '#fb7185';
      }
    }

    const { center } = CM.state;
    return {
      total,
      free,
      maxPowerKw,
      status,
      badgeText,
      badgeClass,
      markerBg,
      distanceKm: haversineKm(center.lat, center.lng, station.lat, station.lng)
    };
  }

  function formatPrice(val, isEstimated = false) {
    const n = Number(val);
    return n === 0 ? 'Gratis' : `${isEstimated ? '~' : ''}€${n.toFixed(2)}`;
  }

  function formatMarkerLabel(station) {
    const n = Number(station.pricePerKwh);
    if (n === 0) return 'Gratis';
    if (CM.state.filters.sort === 'power' && station.meta?.maxPowerKw > 0) {
      return `${station.meta.maxPowerKw}kW`;
    }
    return `€${n.toFixed(2)}`;
  }

  function formatTime(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }

  function debounce(fn, delayMs = 120) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delayMs);
    };
  }

  CM.utils = {
    escapeHtml,
    haversineKm,
    buildBBoxObj,
    buildBBox,
    computeStationMeta,
    formatPrice,
    formatMarkerLabel,
    formatTime,
    debounce
  };
})(window.CargaMapa = window.CargaMapa || {});
