/**
 * CargaMapa · Disponibilidad en Vivo bajo demanda (TomTom Free Tier + AFIR Dinámico)
 */
(function (CM) {
  'use strict';

  const stationLiveCache = new Map();
  let afirDynamicCache = { url: '', ts: 0, statusMap: null };

  async function detectLocalProxy() {
    if (CM.state.proxyAvailable !== null) return CM.state.proxyAvailable;
    if (window.location.protocol === 'file:') return (CM.state.proxyAvailable = false);
    try {
      const res = await fetch('/api/health', { method: 'GET' });
      return (CM.state.proxyAvailable = res.ok);
    } catch {
      return (CM.state.proxyAvailable = false);
    }
  }

  async function smartFetch(targetUrl, extraHeaders = {}) {
    const useProxy = await detectLocalProxy();
    const url = useProxy ? `/api/proxy?url=${encodeURIComponent(targetUrl)}` : targetUrl;
    return fetch(url, { headers: extraHeaders });
  }

  async function queryAfirDynamicFeed(station) {
    const url = (CM.state.liveConfig.afirDynamicUrl || '').trim();
    if (!url) return null;

    let statusMap = null;
    if (afirDynamicCache.url === url && Date.now() - afirDynamicCache.ts < 60000 && afirDynamicCache.statusMap) {
      statusMap = afirDynamicCache.statusMap;
    } else {
      const res = await smartFetch(url);
      if (!res.ok) throw new Error(`Feed AFIR HTTP ${res.status}`);
      const text = (await res.text()).trim();
      if (text.startsWith('<')) {
        statusMap = CM.reveParser.parseDatex2XmlDynamic(text);
      } else {
        statusMap = new Map();
        const json = JSON.parse(text);
        const items = Array.isArray(json) ? json : (json.data || json.statuses || json.evses || []);
        if (Array.isArray(items)) {
          items.forEach(it => {
            const k = it.refillPointId || it.evse_id || it.uid || it.id;
            const st = it.status || it.availability;
            if (k && st) statusMap.set(String(k), CM.reveParser.mapDynamicStatus(st));
          });
        }
      }
      afirDynamicCache = { url, ts: Date.now(), statusMap };
    }

    if (!statusMap?.size) return null;
    let matched = false;
    const connectors = (station.connectors || []).map(c => {
      const key = String(c.refId || station.officialId || station.id);
      if (statusMap.has(key)) {
        matched = true;
        return { ...c, status: statusMap.get(key) };
      }
      return c;
    });
    return matched ? { provider: 'AFIR Dinámico', connectors } : null;
  }

  async function queryTomTomAvailability(station) {
    const key = (CM.state.liveConfig.tomtomApiKey || CM.config.DEFAULT_TOMTOM_API_KEY || '').trim();
    if (!key) return null;

    const nearbyUrl = `https://api.tomtom.com/search/2/nearbySearch/.json?lat=${encodeURIComponent(station.lat)}&lon=${encodeURIComponent(station.lng)}&radius=220&categorySet=7309&limit=8&key=${encodeURIComponent(key)}`;
    const nearbyRes = await fetch(nearbyUrl);
    if (!nearbyRes.ok) {
      throw new Error(nearbyRes.status === 401 || nearbyRes.status === 403
        ? 'API Key de TomTom no válida.'
        : `TomTom HTTP ${nearbyRes.status}`);
    }
    const candidates = ((await nearbyRes.json()).results || []).filter(r => r.dataSources?.chargingAvailability?.id);
    if (!candidates.length) throw new Error('TomTom no tiene telemetría en vivo para este punto.');

    const opLow = (station.operator || '').toLowerCase().split(' ')[0];
    const hit = candidates.find(r => {
      const hay = `${r.poi?.name || ''} ${(r.poi?.brands || []).map(b => b.name).join(' ')}`.toLowerCase();
      return opLow.length > 2 && hay.includes(opLow) && Number(r.dist ?? 999) <= 130;
    }) || candidates[0];

    const availId = hit.dataSources.chargingAvailability.id;
    const availRes = await fetch(`https://api.tomtom.com/search/2/chargingAvailability.json?chargingAvailability=${encodeURIComponent(availId)}&key=${encodeURIComponent(key)}`);
    if (!availRes.ok) throw new Error(`TomTom Availability HTTP ${availRes.status}`);

    const connectors = [];
    let cid = 1;
    ((await availRes.json()).connectors || []).forEach(g => {
      const type = CM.reveParser.mapConnectorStandard(g.connectorType || g.type);
      const kw = Math.round((Number(g.powerKW || g.ratedPowerKW) || (type === 'CCS2' ? 50 : 22)) * 10) / 10;
      const cur = g.availability?.current || {};
      const push = (n, st) => {
        for (let i = 0, lim = Math.min(Number(n) || 0, 12); i < lim; i++) {
          connectors.push({ id: cid++, type, maxPowerKw: kw, status: st });
        }
      };
      push(cur.available, 'Libre');
      push(cur.occupied, 'Ocupado');
      push(cur.reserved, 'Reservado');
      push(cur.outOfService, 'Averiado');
      if ((Number(cur.unknown) || 0) > 0 && !connectors.length) push(cur.unknown, 'Operativo');
    });

    if (!connectors.length) throw new Error('Sin conectores activos reportados por TomTom.');
    return { provider: 'TomTom Live', connectors };
  }

  async function checkStationLiveAvailability(stationId) {
    const state = CM.state;
    const target = state.stations.find(s => s.id === stationId);
    if (!target) return;

    const hasAfir = Boolean((state.liveConfig.afirDynamicUrl || '').trim());
    const hasTomTom = Boolean((state.liveConfig.tomtomApiKey || '').trim());
    if (!hasAfir && !hasTomTom) {
      CM.ui.showToast('Configura tu API Key de TomTom o feed AFIR en "Fuente".', 'info');
      CM.ui.openApiModal();
      return;
    }

    const cached = stationLiveCache.get(stationId);
    if (cached && Date.now() - cached.ts < CM.config.LIVE_CACHE_TTL_MS) {
      applyLive(target, cached);
      CM.ui.showToast(`Estado en vivo (${cached.provider})`, 'info');
      return;
    }

    state.liveCheckingId = stationId;
    rerenderDetail(target);

    try {
      let res = null;
      if (hasAfir) {
        try { res = await queryAfirDynamicFeed(target); } catch (e) { if (!hasTomTom) throw e; }
      }
      if (!res && hasTomTom) res = await queryTomTomAvailability(target);
      if (!res) throw new Error('Sin estado en vivo disponible.');

      const payload = { ...res, ts: Date.now() };
      stationLiveCache.set(stationId, payload);
      applyLive(target, payload);
      CM.ui.showToast(`En vivo actualizado · ${res.provider}`, 'success');
    } catch (err) {
      CM.ui.showToast(err.message || 'No se pudo consultar disponibilidad en vivo.', 'warning');
    } finally {
      state.liveCheckingId = null;
      rerenderDetail(target);
    }
  }

  function applyLive(station, payload) {
    station.connectors = payload.connectors;
    station.isCensus = false;
    station.liveProvider = payload.provider;
    station.lastUpdated = new Date(payload.ts).toISOString();
    CM.ui.applyFiltersAndRender();
    rerenderDetail(station);
  }

  function rerenderDetail(station) {
    if (CM.state.selectedId === station.id) {
      CM.ui.renderDetailPanel({ ...station, meta: CM.utils.computeStationMeta(station) });
    }
  }

  CM.live = { detectLocalProxy, smartFetch, checkStationLiveAvailability };
})(window.CargaMapa = window.CargaMapa || {});
