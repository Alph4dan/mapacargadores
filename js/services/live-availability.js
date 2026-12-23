/**
 * CargaMapa · Servicio de Disponibilidad en Vivo bajo demanda
 * Soporta:
 *   1) Endpoints dinámicos oficiales AFIR (DATEX II EnergyInfrastructureStatusPublication / OCPI)
 *   2) TomTom EV Charging Stations Availability API (capa gratuita 2.500 req/día)
 */
(function (CM) {
  'use strict';

  const stationLiveCache = new Map(); // stationId -> { ts, provider, connectors, rawSummary }
  let afirDynamicCache = { url: '', ts: 0, statusMap: null };

  /**
   * Detecta si la app se está ejecutando detrás del proxy local opcional (server/proxy.mjs)
   */
  async function detectLocalProxy() {
    if (CM.state.proxyAvailable !== null) return CM.state.proxyAvailable;
    if (window.location.protocol === 'file:') {
      CM.state.proxyAvailable = false;
      return false;
    }
    try {
      const res = await fetch('/api/health', { method: 'GET' });
      CM.state.proxyAvailable = res.ok;
    } catch {
      CM.state.proxyAvailable = false;
    }
    return CM.state.proxyAvailable;
  }

  /**
   * Envuelve una URL externa a través del proxy local cuando está activo para evitar bloqueos CORS
   */
  async function smartFetch(targetUrl, extraHeaders = {}) {
    const useProxy = await detectLocalProxy();
    if (useProxy) {
      const proxyUrl = `/api/proxy?url=${encodeURIComponent(targetUrl)}`;
      return fetch(proxyUrl, { headers: extraHeaders });
    }
    return fetch(targetUrl, { headers: extraHeaders });
  }

  function mapTomTomConnectorType(raw) {
    const s = String(raw || '').toLowerCase();
    if (s.includes('ccs') || s.includes('combo') || s.includes('tesla')) return 'CCS2';
    if (s.includes('chademo')) return 'CHAdeMO';
    if (s.includes('schuko') || s.includes('domestic') || s.includes('standardhousehold')) return 'Schuko';
    return 'Tipo 2';
  }

  async function queryAfirDynamicFeed(station) {
    const url = (CM.state.liveConfig.afirDynamicUrl || '').trim();
    if (!url) return null;

    // Cachear el snapshot dinámico AFIR 60 segundos
    let statusMap = null;
    if (afirDynamicCache.url === url && Date.now() - afirDynamicCache.ts < 60 * 1000 && afirDynamicCache.statusMap) {
      statusMap = afirDynamicCache.statusMap;
    } else {
      const res = await smartFetch(url);
      if (!res.ok) throw new Error(`Feed AFIR HTTP ${res.status}`);
      const text = await res.text();

      if (text.trim().startsWith('<')) {
        statusMap = CM.reveParser.parseDatex2XmlDynamic(text);
      } else {
        const json = JSON.parse(text);
        statusMap = new Map();
        const items = Array.isArray(json) ? json : (json.data || json.statuses || json.evses || []);
        if (Array.isArray(items)) {
          items.forEach(item => {
            const key = item.refillPointId || item.evse_id || item.uid || item.id;
            const st = item.status || item.availability;
            if (key && st) statusMap.set(String(key), CM.reveParser.mapDynamicStatus(st));
          });
        }
      }
      afirDynamicCache = { url, ts: Date.now(), statusMap };
    }

    if (!statusMap || statusMap.size === 0) return null;

    let matchedAny = false;
    const updatedConnectors = (station.connectors || []).map(c => {
      const key = c.refId || station.officialId || station.id;
      if (key && statusMap.has(String(key))) {
        matchedAny = true;
        return { ...c, status: statusMap.get(String(key)) };
      }
      return c;
    });

    if (!matchedAny) return null;
    return {
      provider: 'AFIR Dinámico',
      connectors: updatedConnectors
    };
  }

  async function queryTomTomAvailability(station) {
    const key = (CM.state.liveConfig.tomtomApiKey || CM.config.DEFAULT_TOMTOM_API_KEY || '').trim();
    if (!key) return null;

    // Paso 1: Localizar el POI EV más cercano (radio 200m) directamente desde el navegador (TomTom soporta CORS *)
    const nearbyUrl = `https://api.tomtom.com/search/2/nearbySearch/.json?lat=${encodeURIComponent(station.lat)}&lon=${encodeURIComponent(station.lng)}&radius=200&categorySet=7309&limit=8&key=${encodeURIComponent(key)}`;
    const nearbyRes = await fetch(nearbyUrl);
    if (!nearbyRes.ok) {
      if (nearbyRes.status === 403 || nearbyRes.status === 401) {
        throw new Error('API Key de TomTom inválida o sin permiso de Search / EV Availability.');
      }
      throw new Error(`TomTom Nearby HTTP ${nearbyRes.status}`);
    }
    const nearbyJson = await nearbyRes.json();
    const results = Array.isArray(nearbyJson.results) ? nearbyJson.results : [];

    const candidates = results.filter(r => r.dataSources?.chargingAvailability?.id);
    if (candidates.length === 0) {
      throw new Error('TomTom no tiene telemetría en vivo publicada para este punto.');
    }

    // Preferir coincidencia por operador cercano; si no, el más próximo en distancia
    const opLow = (station.operator || '').toLowerCase().split(' ')[0];
    const matched = candidates.find(r => {
      const hay = `${r.poi?.name || ''} ${(r.poi?.brands || []).map(b => b.name).join(' ')}`.toLowerCase();
      return opLow && opLow.length > 2 && hay.includes(opLow) && Number(r.dist ?? 999) <= 120;
    }) || candidates[0];

    const availId = matched.dataSources.chargingAvailability.id;
    // Paso 2: Consultar estado en vivo de los conectores (GET directo con CORS *)
    const availUrl = `https://api.tomtom.com/search/2/chargingAvailability.json?chargingAvailability=${encodeURIComponent(availId)}&key=${encodeURIComponent(key)}`;
    const availRes = await fetch(availUrl);
    if (!availRes.ok) throw new Error(`TomTom Availability HTTP ${availRes.status}`);
    const availJson = await availRes.json();

    const groups = Array.isArray(availJson.connectors) ? availJson.connectors : [];
    if (groups.length === 0) {
      throw new Error('TomTom no devolvió conectores activos para esta estación.');
    }

    const connectors = [];
    let cid = 1;
    groups.forEach(g => {
      const type = mapTomTomConnectorType(g.connectorType || g.type);
      const kw = Math.round((Number(g.powerKW || g.ratedPowerKW) || (type === 'CCS2' ? 50 : 22)) * 10) / 10;
      const cur = g.availability?.current || {};
      const pushSlots = (count, statusLabel) => {
        const capped = Math.min(Number(count) || 0, 12);
        for (let i = 0; i < capped; i++) {
          connectors.push({ id: cid++, type, maxPowerKw: kw, status: statusLabel });
        }
      };
      pushSlots(cur.available, 'Libre');
      pushSlots(cur.occupied, 'Ocupado');
      pushSlots(cur.reserved, 'Reservado');
      pushSlots(cur.outOfService, 'Averiado');
      if ((Number(cur.unknown) || 0) > 0 && connectors.length === 0) {
        pushSlots(cur.unknown, 'Operativo');
      }
    });

    if (connectors.length === 0) {
      throw new Error('Sin datos de ocupación actuales en TomTom.');
    }

    return {
      provider: 'TomTom Live',
      connectors
    };
  }

  /**
   * Consulta bajo demanda la disponibilidad en vivo para una estación concreta.
   * No gasta cuota hasta que el usuario lo solicita.
   */
  async function checkStationLiveAvailability(stationId) {
    const state = CM.state;
    const target = state.stations.find(s => s.id === stationId);
    if (!target) return;

    const hasAfir = Boolean((state.liveConfig.afirDynamicUrl || '').trim());
    const hasTomTom = Boolean((state.liveConfig.tomtomApiKey || '').trim());

    if (!hasAfir && !hasTomTom) {
      CM.ui.showToast('Configura tu API Key gratuita de TomTom o un endpoint dinámico AFIR en "Fuente".', 'info');
      CM.ui.openApiModal();
      return;
    }

    const cached = stationLiveCache.get(stationId);
    if (cached && Date.now() - cached.ts < CM.config.LIVE_CACHE_TTL_MS) {
      applyLiveResultToStation(target, cached);
      CM.ui.showToast(`Disponibilidad en vivo (caché ${cached.provider})`, 'info');
      return;
    }

    state.liveCheckingId = stationId;
    rerenderSelectedStation(target);

    try {
      let liveResult = null;
      if (hasAfir) {
        try {
          liveResult = await queryAfirDynamicFeed(target);
        } catch (err) {
          if (!hasTomTom) throw err;
        }
      }
      if (!liveResult && hasTomTom) {
        liveResult = await queryTomTomAvailability(target);
      }

      if (!liveResult) {
        throw new Error('No se encontró estado en vivo para esta estación.');
      }

      const payload = { ...liveResult, ts: Date.now() };
      stationLiveCache.set(stationId, payload);
      applyLiveResultToStation(target, payload);
      CM.ui.showToast(`Estado en vivo actualizado vía ${liveResult.provider}`, 'success');
    } catch (err) {
      const isCorsLike = err instanceof TypeError || /failed to fetch/i.test(err.message || '');
      const msg = isCorsLike
        ? 'Bloqueo CORS del navegador. Ejecuta "node server/proxy.mjs" para consultar TomTom/AFIR en vivo.'
        : err.message;
      CM.ui.showToast(msg, 'warning');
    } finally {
      state.liveCheckingId = null;
      rerenderSelectedStation(target);
    }
  }

  function applyLiveResultToStation(station, payload) {
    station.connectors = payload.connectors;
    station.isCensus = false;
    station.liveVerifiedAt = new Date(payload.ts).toISOString();
    station.liveProvider = payload.provider;
    station.lastUpdated = station.liveVerifiedAt;

    CM.ui.applyFiltersAndRender();
    rerenderSelectedStation(station);
  }

  function rerenderSelectedStation(station) {
    if (CM.state.selectedId === station.id) {
      const enriched = { ...station, meta: CM.utils.computeStationMeta(station) };
      CM.ui.renderDetailPanel(enriched);
      CM.ui.refreshIcons();
    }
  }

  CM.live = {
    detectLocalProxy,
    smartFetch,
    checkStationLiveAvailability
  };
})(window.CargaMapa = window.CargaMapa || {});
