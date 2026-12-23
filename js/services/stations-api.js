/**
 * CargaMapa · Orquestador de Datos Públicos
 * Arquitectura Híbrida sin costes:
 *   - Estáticos: Feeds Oficiales REVE / NAP (DATEX II, OCPI, GeoJSON) + OpenStreetMap (Overpass) [+ OCM opcional]
 *   - En vivo bajo demanda: TomTom EV Availability / AFIR Dinámico (ver live-availability.js)
 */
(function (CM) {
  'use strict';

  let activeFetchController = null;
  const osmAreaCache = new Map();
  const ocmAreaCache = new Map();
  let reveRemoteCache = { url: '', ts: 0, stations: [] };

  function abortPendingFetch() {
    if (activeFetchController) {
      activeFetchController.abort();
      activeFetchController = null;
    }
  }

  function normalizeOperator(tags) {
    const raw = (tags.operator || tags.brand || tags.network || '').trim();
    if (!raw) return 'Red Pública';
    const low = raw.toLowerCase();
    if (low.includes('iberdrola')) return 'Iberdrola';
    if (low.includes('endesa') || low.includes('enel')) return 'Endesa X Way';
    if (low.includes('repsol') || low.includes('waylet') || low.includes('ibil')) return 'Repsol Waylet';
    if (low.includes('zunder') || low.includes('easycharger')) return 'Zunder';
    if (low.includes('tesla')) return 'Tesla Supercharger';
    if (low.includes('ionity')) return 'Ionity';
    if (low.includes('wenea')) return 'Wenea';
    if (low.includes('acciona')) return 'Acciona Recarga';
    if (low.includes('allego')) return 'Allego';
    if (low.includes('mercadona')) return 'Mercadona';
    if (low.includes('lidl')) return 'Lidl';
    if (low.includes('total')) return 'TotalEnergies';
    if (low.includes('powerdot') || low.includes('power dot')) return 'Powerdot';
    if (low.includes('telpark') || low.includes('empark')) return 'Telpark';
    if (low.includes('endolla') || low === 'amb' || low.includes('b:sm')) return 'Endolla Barcelona';
    if (low.includes('emt')) return 'EMT Madrid';
    if (low.includes('bp ') || low === 'bp' || low.includes('bp pulse')) return 'BP pulse';
    return raw.length > 26 ? raw.slice(0, 24) + '…' : raw;
  }

  function parsePowerKw(rawVal, fallbackKw) {
    if (!rawVal) return fallbackKw;
    const str = String(rawVal).replace(',', '.');
    const parts = str.split(/[;|/]/);
    let best = 0;
    for (const part of parts) {
      const match = part.match(/(\d+(?:\.\d+)?)\s*(kw|w|kva)?/i);
      if (match) {
        let num = parseFloat(match[1]);
        const unit = (match[2] || 'kw').toLowerCase();
        if (unit === 'w' || num > 1000) num = Math.round((num / 1000) * 10) / 10;
        if (num > best && num <= 1000) best = num;
      }
    }
    return best > 0 ? Math.round(best * 10) / 10 : fallbackKw;
  }

  function estimateOperatorTariff(operator, maxPowerKw, tags) {
    if (tags.fee === 'no' || tags.fee === 'free' || tags.charge === '0' || /\b(gratis|free|gratuito)\b/i.test(tags.charge || '')) {
      return { pricePerKwh: 0.00, priceEstimated: false, tariffNote: 'Recarga gratuita' };
    }
    if (tags.charge) {
      const m = String(tags.charge).replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(?:€|eur)/i);
      if (m) {
        const parsed = parseFloat(m[1]);
        if (parsed >= 0 && parsed <= 2.5) {
          return { pricePerKwh: parsed, priceEstimated: false, tariffNote: `Tarifa: ${tags.charge}` };
        }
      }
    }
    const opBase = {
      'Mercadona': 0.25,
      'Lidl': 0.35,
      'Endolla Barcelona': 0.35,
      'EMT Madrid': 0.35,
      'Acciona Recarga': 0.34,
      'Tesla Supercharger': 0.39,
      'Telpark': 0.39,
      'Endesa X Way': maxPowerKw >= 50 ? 0.45 : 0.39,
      'Wenea': maxPowerKw >= 50 ? 0.46 : 0.39,
      'Iberdrola': maxPowerKw >= 150 ? 0.54 : (maxPowerKw >= 50 ? 0.45 : 0.39),
      'Repsol Waylet': maxPowerKw >= 150 ? 0.54 : 0.47,
      'TotalEnergies': 0.45,
      'Powerdot': 0.49,
      'Zunder': maxPowerKw >= 150 ? 0.53 : 0.45,
      'Allego': 0.58,
      'BP pulse': 0.55,
      'Ionity': 0.65
    };
    const est = opBase[operator] ?? (maxPowerKw >= 150 ? 0.52 : (maxPowerKw >= 50 ? 0.45 : 0.36));
    return {
      pricePerKwh: est,
      priceEstimated: true,
      tariffNote: 'Tarifa orientativa según operador'
    };
  }

  function parseOsmConnectors(tags, operator) {
    const isBroken = ['broken', 'closed', 'out_of_order', 'non_operational'].includes((tags.operational_status || '').toLowerCase())
      || Boolean(tags['disused:amenity']) || tags.construction === 'yes';
    const isCustomers = tags.access === 'customers' || tags.access === 'permissive';
    const connStatus = isBroken ? 'Fuera de servicio' : (isCustomers ? 'Solo clientes' : 'Operativo');

    const stationMaxKw = parsePowerKw(tags['charging_station:output'] || tags.output, 0);
    const defs = [
      { keys: ['socket:type2_combo', 'socket:ccs', 'socket:tesla_supercharger_ccs', 'socket:tesla_supercharger'], type: 'CCS2', defaultKw: operator === 'Tesla Supercharger' ? 250 : (operator === 'Ionity' ? 350 : 100) },
      { keys: ['socket:type2', 'socket:type2_cable'], type: 'Tipo 2', defaultKw: 22 },
      { keys: ['socket:chademo'], type: 'CHAdeMO', defaultKw: 50 },
      { keys: ['socket:schuko', 'socket:cee_blue', 'socket:typee'], type: 'Schuko', defaultKw: 3.7 }
    ];

    const connectors = [];
    let nextId = 1;

    for (const def of defs) {
      let count = 0;
      let kw = 0;
      for (const k of def.keys) {
        if (tags[k] && tags[k] !== 'no' && tags[k] !== '0') {
          const parsedCount = parseInt(tags[k], 10);
          count += Number.isNaN(parsedCount) ? 1 : Math.max(1, parsedCount);
        }
        if (tags[`${k}:output`]) {
          kw = Math.max(kw, parsePowerKw(tags[`${k}:output`], 0));
        }
      }
      if (count > 0) {
        const finalKw = kw || stationMaxKw || def.defaultKw;
        const capped = Math.min(count, 10);
        for (let i = 0; i < capped; i++) {
          connectors.push({ id: nextId++, type: def.type, maxPowerKw: finalKw, status: connStatus });
        }
      }
    }

    if (connectors.length === 0) {
      const cap = Math.min(8, Math.max(1, parseInt(tags.capacity, 10) || 2));
      const isFastOp = ['Tesla Supercharger', 'Ionity', 'Zunder'].includes(operator) || stationMaxKw >= 50;
      const fallbackType = isFastOp ? 'CCS2' : 'Tipo 2';
      const fallbackKw = stationMaxKw || (isFastOp ? 120 : 22);
      for (let i = 0; i < cap; i++) {
        connectors.push({ id: nextId++, type: fallbackType, maxPowerKw: fallbackKw, status: connStatus });
      }
    }

    return connectors;
  }

  function parseOsmElement(el, fallbackCity, nowIso) {
    const tags = el.tags || {};
    if (tags.access === 'private' || tags.access === 'no') return null;
    if (tags.motorcar === 'no') return null;
    const hasCarSockets = Boolean(tags['socket:type2'] || tags['socket:type2_cable'] || tags['socket:type2_combo'] || tags['socket:chademo'] || tags['socket:tesla_supercharger']);
    if ((tags.bicycle === 'yes' || tags.bicycle === 'designated') && tags.motorcar !== 'yes' && !hasCarSockets) {
      return null;
    }

    const lat = Number(el.lat ?? el.center?.lat);
    const lng = Number(el.lon ?? el.center?.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

    const operator = normalizeOperator(tags);
    const connectors = parseOsmConnectors(tags, operator);
    const maxPowerKw = connectors.reduce((m, c) => Math.max(m, Number(c.maxPowerKw) || 0), 0);
    const tariff = estimateOperatorTariff(operator, maxPowerKw, tags);

    const street = tags['addr:street']
      ? `${tags['addr:street']}${tags['addr:housenumber'] ? ' ' + tags['addr:housenumber'] : ''}`
      : (tags['addr:place'] || tags.location || tags.description || '');
    const city = tags['addr:city'] || tags['addr:town'] || tags['addr:municipality'] || fallbackCity || 'España';
    const name = tags.name || tags['name:es'] || (street ? `${operator} · ${street}` : `Punto de recarga ${operator}`);
    const address = street || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`;

    const amenities = [];
    if (tags.opening_hours === '24/7') amenities.push('24h');
    else if (tags.opening_hours) amenities.push(`Horario: ${tags.opening_hours.slice(0, 22)}`);
    if (tags.covered === 'yes' || tags.parking === 'underground') amenities.push('Techo');
    if (tags.parking || tags.access === 'customers') amenities.push('Parking');
    if (tags['payment:contactless'] === 'yes' || tags['payment:credit_cards'] === 'yes') amenities.push('Pago tarjeta');
    if (tags['payment:app'] === 'yes' || tags['authentication:app'] === 'yes') amenities.push('Pago App');
    if (tags.lit === 'yes') amenities.push('Iluminado');

    return {
      id: `osm-${el.type}-${el.id}`,
      name,
      operator,
      address,
      city,
      lat,
      lng,
      pricePerKwh: tariff.pricePerKwh,
      priceEstimated: tariff.priceEstimated,
      tariffNote: tariff.tariffNote,
      idleFee: tags.access === 'customers' ? 'Acceso clientes' : 'Acceso público',
      amenities,
      connectors,
      isCensus: true,
      sourceName: 'OpenStreetMap',
      sources: ['OpenStreetMap'],
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      lastUpdated: nowIso
    };
  }

  /**
   * 1) Obtiene estaciones estáticas de feeds oficiales REVE / NAP (remoto y/o fichero local)
   */
  async function getOfficialReveNapStations(lat, lng, radiusKm, forceRefresh = false) {
    const { reveConfig } = CM.state;
    const collected = [];

    // 1A. Fichero oficial local importado (DATEX II XML / JSON / OCPI / GeoJSON)
    if (Array.isArray(reveConfig.localStations) && reveConfig.localStations.length > 0) {
      collected.push(...reveConfig.localStations);
    }

    // 1B. URL oficial REVE / NAP configurada
    const url = (reveConfig.staticUrl || '').trim();
    if (url) {
      if (!forceRefresh && reveRemoteCache.url === url && Date.now() - reveRemoteCache.ts < 15 * 60 * 1000) {
        collected.push(...reveRemoteCache.stations);
      } else {
        const headers = {};
        if (reveConfig.authHeader && reveConfig.authValue) {
          headers[reveConfig.authHeader] = reveConfig.authValue;
        }
        const res = await CM.live.smartFetch(url, headers);
        if (!res.ok) throw new Error(`Feed REVE/NAP HTTP ${res.status}`);
        const text = await res.text();
        const parsed = CM.reveParser.parseOfficialPayload(text, CM.state.center.label);
        reveRemoteCache = { url, ts: Date.now(), stations: parsed };
        collected.push(...parsed);
      }
    }

    if (collected.length === 0) return [];
    const maxDist = Math.max(radiusKm * 1.4, 12);
    return collected.filter(s => CM.utils.haversineKm(lat, lng, s.lat, s.lng) <= maxDist);
  }

  /**
   * 2) Consulta directa OpenStreetMap (Overpass API con espejos y caché)
   */
  async function queryOsmStationsRaw(lat, lng, radiusKm = 8, forceRefresh = false, signal = null) {
    const bbox = CM.utils.buildBBox(lat, lng, radiusKm);
    const cached = osmAreaCache.get(bbox);
    if (!forceRefresh && cached && Date.now() - cached.ts < CM.config.CACHE_TTL_MS) {
      return cached.stations;
    }

    const query = `[out:json][timeout:16];(node["amenity"="charging_station"](${bbox});way["amenity"="charging_station"](${bbox}););out center tags 240;`;
    let lastErr = null;

    for (const endpoint of CM.config.OVERPASS_ENDPOINTS) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await Promise.race([
          fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: 'data=' + encodeURIComponent(query),
            signal: signal || undefined
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Overpass')), 11000))
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const elements = Array.isArray(json.elements) ? json.elements : [];
        const nowIso = new Date().toISOString();
        const parsed = elements
          .map(el => parseOsmElement(el, CM.state.center.label, nowIso))
          .filter(Boolean);

        osmAreaCache.set(bbox, { ts: Date.now(), stations: parsed });
        return parsed;
      } catch (err) {
        if (signal?.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('Sin respuesta de Overpass');
  }

  /**
   * 3) Consulta directa Open Charge Map v3 (GET simple sin preflight CORS)
   */
  async function queryOcmStationsRaw(lat, lng, radiusKm = 10, forceRefresh = false, signal = null) {
    const distKm = Math.min(30, Math.max(5, Math.round(radiusKm)));
    const apiKey = (CM.state.ocmApiKey || CM.config.DEFAULT_OCM_API_KEY || '').trim();
    if (!apiKey) return [];

    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${distKm},${apiKey.slice(0, 8)}`;
    const cached = ocmAreaCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.ts < CM.config.CACHE_TTL_MS) {
      return cached.stations;
    }

    const params = new URLSearchParams({
      output: 'json',
      latitude: String(lat),
      longitude: String(lng),
      distance: String(distKm),
      distanceunit: 'KM',
      maxresults: '180',
      compact: 'false',
      verbose: 'false',
      key: apiKey
    });

    const res = await fetch(`https://api.openchargemap.io/v3/poi/?${params.toString()}`, {
      signal: signal || undefined
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('La API Key de Open Charge Map no es válida o fue rechazada.');
      }
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Respuesta inesperada de Open Charge Map');

    const nowIso = new Date().toISOString();
    const parsed = data.map(item => {
      const addr = item.AddressInfo || {};
      const opRaw = item.OperatorInfo?.Title || '';
      const operator = normalizeOperator({ operator: opRaw });
      const isOperational = item.StatusType ? item.StatusType.IsOperational !== false : true;
      const usageTitle = item.UsageType?.Title || '';
      const isCustomerOnly = /private|staff|visitors|customers|clientes/i.test(usageTitle);
      const connsRaw = Array.isArray(item.Connections) ? item.Connections : [];

      const connectors = [];
      let cid = 1;
      connsRaw.forEach(c => {
        const title = `${c.ConnectionType?.Title || ''} ${c.ConnectionType?.FormalName || ''}`.toLowerCase();
        const typeId = Number(c.ConnectionTypeID);
        let type = 'Tipo 2';
        if (title.includes('ccs') || title.includes('combo') || typeId === 33 || typeId === 32 || typeId === 27) {
          type = 'CCS2';
        } else if (title.includes('chademo') || typeId === 2) {
          type = 'CHAdeMO';
        } else if (title.includes('schuko') || title.includes('cee 7') || typeId === 28 || typeId === 13) {
          type = 'Schuko';
        }

        let rawKw = Number(c.PowerKW);
        if (!rawKw && c.Voltage && c.Amps) {
          rawKw = (Number(c.Voltage) * Number(c.Amps)) / 1000;
        }
        const kw = Math.round((rawKw || (type === 'CCS2' ? 50 : 22)) * 10) / 10;
        const qty = Math.min(10, Math.max(1, Number(c.Quantity) || 1));
        const cOp = c.StatusType ? c.StatusType.IsOperational !== false : isOperational;
        const connStatus = !cOp ? 'Fuera de servicio' : (isCustomerOnly ? 'Solo clientes' : 'Operativo');

        for (let i = 0; i < qty; i++) {
          connectors.push({ id: cid++, type, maxPowerKw: kw, status: connStatus });
        }
      });

      if (connectors.length === 0) {
        const fallbackCount = Math.min(6, Math.max(1, Number(item.NumberOfPoints) || 1));
        const connStatus = !isOperational ? 'Fuera de servicio' : (isCustomerOnly ? 'Solo clientes' : 'Operativo');
        for (let i = 0; i < fallbackCount; i++) {
          connectors.push({ id: i + 1, type: 'Tipo 2', maxPowerKw: 22, status: connStatus });
        }
      }

      const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
      const costRaw = (item.UsageCost || '').trim();
      const isFree = (item.UsageType?.IsPayAtLocation === false && /\b(free|gratis|gratuito|0,00|0\.00|sin coste)\b/i.test(costRaw))
        || /^(free|gratis|gratuito|0([.,]00)?\s*€?)$/i.test(costRaw);

      const tariff = estimateOperatorTariff(operator, maxKw, {
        charge: costRaw,
        fee: isFree ? 'no' : 'yes'
      });

      const amenities = [];
      if (item.UsageType?.IsMembershipRequired === false) amenities.push('Sin suscripción');
      if (item.UsageType?.IsPayAtLocation) amenities.push('Pago en punto');
      if (addr.AccessComments) amenities.push(addr.AccessComments.slice(0, 36));

      const streetParts = [addr.AddressLine1, addr.AddressLine2].filter(Boolean).join(', ');

      return {
        id: `ocm-${item.ID}`,
        name: addr.Title || `${operator} · Punto de recarga`,
        operator,
        address: streetParts || addr.Town || 'Dirección pública',
        city: addr.Town || addr.StateOrProvince || CM.state.center.label || 'España',
        lat: Number(addr.Latitude),
        lng: Number(addr.Longitude),
        pricePerKwh: tariff.pricePerKwh,
        priceEstimated: tariff.priceEstimated,
        tariffNote: costRaw ? `Tarifa OCM: ${costRaw}` : tariff.tariffNote,
        idleFee: usageTitle || 'Acceso público',
        amenities,
        connectors,
        isCensus: true,
        sourceName: 'Open Charge Map',
        sources: ['Open Charge Map'],
        sourceUrl: `https://openchargemap.org/site/poi/details/${item.ID}`,
        lastUpdated: item.DateLastStatusUpdate || nowIso
      };
    }).filter(s => !Number.isNaN(s.lat) && !Number.isNaN(s.lng));

    ocmAreaCache.set(cacheKey, { ts: Date.now(), stations: parsed });
    return parsed;
  }

  /**
   * MODO HÍBRIDO RECOMENDADO (Sin costes):
   * Fusiona REVE/NAP oficial + OpenStreetMap (+ Open Charge Map si está habilitado)
   */
  async function fetchHybridStaticChargers(lat, lng, radiusKm = 8, forceRefresh = false) {
    const state = CM.state;
    abortPendingFetch();
    const controller = new AbortController();
    activeFetchController = controller;

    CM.ui.setLoadingState(true, `Fusionando fuentes públicas en ${state.center.label || 'esta zona'}...`);

    const tasks = [
      getOfficialReveNapStations(lat, lng, radiusKm, forceRefresh),
      queryOsmStationsRaw(lat, lng, radiusKm, forceRefresh, controller.signal),
      state.includeOcmInHybrid
        ? queryOcmStationsRaw(lat, lng, Math.max(9, radiusKm), forceRefresh, controller.signal)
        : Promise.resolve([])
    ];

    const [reveRes, osmRes, ocmRes] = await Promise.allSettled(tasks);
    if (controller.signal.aborted) return false;

    const reveList = reveRes.status === 'fulfilled' ? reveRes.value : [];
    const osmList = osmRes.status === 'fulfilled' ? osmRes.value : [];
    const ocmList = ocmRes.status === 'fulfilled' ? ocmRes.value : [];

    if (reveRes.status === 'rejected' && state.reveConfig.staticUrl) {
      CM.ui.showToast(`Feed REVE/NAP no accesible (${reveRes.reason?.message || 'CORS'}). Usando OSM.`, 'warning');
    }

    const merged = CM.reveParser.mergeAndDeduplicateStations(reveList, osmList, ocmList);

    CM.ui.setLoadingState(false);

    if (merged.length === 0 && osmRes.status === 'rejected' && ocmRes.status === 'rejected') {
      state.stations = CM.demo.buildSimulatedStations();
      state.sourceMode = 'demo';
      state.isDemo = true;
      CM.ui.updateModeBadge();
      CM.ui.applyFiltersAndRender();
      CM.ui.showToast('Sin conexión a fuentes públicas. Mostrando respaldo local.', 'warning');
      return false;
    }

    state.stations = merged;
    state.sourceMode = 'hybrid';
    state.isDemo = false;
    state.lastFetchedCenter = { lat, lng };
    CM.ui.updateModeBadge();
    CM.ui.applyFiltersAndRender();
    return true;
  }

  async function fetchPublicOsmChargers(lat, lng, radiusKm = 8, forceRefresh = false) {
    const state = CM.state;
    abortPendingFetch();
    const controller = new AbortController();
    activeFetchController = controller;

    CM.ui.setLoadingState(true, `Consultando OpenStreetMap en ${state.center.label || 'esta zona'}...`);
    try {
      const parsed = await queryOsmStationsRaw(lat, lng, radiusKm, forceRefresh, controller.signal);
      if (controller.signal.aborted) return false;
      state.stations = parsed;
      state.sourceMode = 'osm';
      state.isDemo = false;
      state.lastFetchedCenter = { lat, lng };
      CM.ui.setLoadingState(false);
      CM.ui.updateModeBadge();
      CM.ui.applyFiltersAndRender();
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      CM.ui.setLoadingState(false);
      CM.ui.showToast(`Overpass OSM: ${err.message}`, 'warning');
      return false;
    }
  }

  async function fetchOpenChargeMapChargers(lat, lng, radiusKm = 10, forceRefresh = false) {
    const state = CM.state;
    abortPendingFetch();
    const controller = new AbortController();
    activeFetchController = controller;

    CM.ui.setLoadingState(true, `Consultando Open Charge Map en ${state.center.label || 'esta zona'}...`);
    try {
      const parsed = await queryOcmStationsRaw(lat, lng, radiusKm, forceRefresh, controller.signal);
      if (controller.signal.aborted) return false;
      state.stations = parsed;
      state.sourceMode = 'ocm';
      state.isDemo = false;
      state.lastFetchedCenter = { lat, lng };
      CM.ui.setLoadingState(false);
      CM.ui.updateModeBadge();
      CM.ui.applyFiltersAndRender();
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      CM.ui.setLoadingState(false);
      CM.ui.showToast(`Open Charge Map (${err.message}). Respaldo OpenStreetMap...`, 'warning');
      await fetchPublicOsmChargers(lat, lng, radiusKm, forceRefresh);
      return false;
    }
  }

  async function fetchFromProxy(config) {
    const state = CM.state;
    try {
      const headers = {};
      if (config.headerName && config.headerValue) {
        headers[config.headerName] = config.headerValue;
      }
      const res = await CM.live.smartFetch(config.url, headers);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = CM.reveParser.parseOfficialPayload(text, state.center.label);

      state.stations = parsed;
      state.sourceMode = 'custom';
      state.isDemo = false;
      state.apiConfig = { ...config };
      CM.ui.updateModeBadge();
      CM.ui.applyFiltersAndRender();
      CM.ui.closeApiModal();
      CM.ui.showToast(`Conectado: ${state.stations.length} estaciones cargadas.`, 'success');
    } catch (err) {
      CM.ui.showToast(`Error al conectar endpoint: ${err.message}`, 'error');
    }
  }

  async function loadStationsForArea(lat, lng, radiusKm = 8, forceRefresh = false) {
    const state = CM.state;
    if (state.sourceMode === 'hybrid') {
      await fetchHybridStaticChargers(lat, lng, radiusKm, forceRefresh);
    } else if (state.sourceMode === 'ocm') {
      await fetchOpenChargeMapChargers(lat, lng, Math.max(10, radiusKm), forceRefresh);
    } else if (state.sourceMode === 'osm') {
      await fetchPublicOsmChargers(lat, lng, radiusKm, forceRefresh);
    } else if (state.sourceMode === 'custom' && state.apiConfig.url) {
      await fetchFromProxy(state.apiConfig);
    } else {
      CM.ui.applyFiltersAndRender();
    }
  }

  async function geocodeAndFly(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return;
    CM.ui.setLoadingState(true, `Buscando ubicación "${q}"...`);
    try {
      const params = new URLSearchParams({ format: 'json', q, limit: '1', addressdetails: '1' });
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
        headers: { 'Accept-Language': 'es' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const results = await res.json();
      if (!Array.isArray(results) || results.length === 0) {
        CM.ui.setLoadingState(false);
        CM.ui.showToast(`No se encontró la ubicación "${q}".`, 'warning');
        return;
      }

      const hit = results[0];
      const lat = Number(hit.lat);
      const lng = Number(hit.lon);
      const shortName = hit.address?.city || hit.address?.town || hit.address?.village || hit.name || q;

      CM.ui.clearSearchInputs();
      CM.state.center = { lat, lng, label: shortName, radiusKm: 8 };
      CM.ui.renderCityPills();
      CM.map.flyToArea(lat, lng, 13, 0.9);
      await loadStationsForArea(lat, lng, 8, false);
      CM.ui.showToast(`Cargadores públicos cerca de ${shortName}`, 'success');
    } catch (err) {
      CM.ui.setLoadingState(false);
      CM.ui.showToast(`Error al buscar ubicación: ${err.message}`, 'error');
    }
  }

  async function refreshStations() {
    const state = CM.state;
    if (state.sourceMode === 'hybrid') {
      const ok = await fetchHybridStaticChargers(state.center.lat, state.center.lng, state.center.radiusKm || 8, true);
      if (ok) CM.ui.showToast(`Fusión actualizada (${state.stations.length} estaciones)`, 'success');
      return;
    }
    if (state.sourceMode === 'osm') {
      const ok = await fetchPublicOsmChargers(state.center.lat, state.center.lng, state.center.radiusKm || 8, true);
      if (ok) CM.ui.showToast(`OpenStreetMap actualizado (${state.stations.length} estaciones)`, 'success');
      return;
    }
    if (state.sourceMode === 'ocm') {
      const ok = await fetchOpenChargeMapChargers(state.center.lat, state.center.lng, state.center.radiusKm || 10, true);
      if (ok) CM.ui.showToast(`Open Charge Map actualizado (${state.stations.length} estaciones)`, 'success');
      return;
    }
    if (state.sourceMode === 'custom' && state.apiConfig.url) {
      CM.ui.setLoadingState(true, 'Actualizando desde endpoint...');
      await fetchFromProxy(state.apiConfig);
      CM.ui.setLoadingState(false);
      return;
    }

    const icon = document.getElementById('refreshIcon');
    icon?.classList.add('animate-spin');
    setTimeout(() => {
      const now = new Date().toISOString();
      const pool = ['Libre', 'Libre', 'Ocupado', 'Reservado'];
      state.stations = state.stations.map(s => ({
        ...s,
        connectors: s.connectors.map(c => (c.status === 'Averiado' || Math.random() >= 0.14) ? c : { ...c, status: pool[Math.floor(Math.random() * pool.length)] }),
        lastUpdated: now
      }));
      CM.ui.applyFiltersAndRender();
      icon?.classList.remove('animate-spin');
      CM.ui.showToast('Estado simulado actualizado', 'success');
    }, 400);
  }

  CM.api = {
    abortPendingFetch,
    fetchHybridStaticChargers,
    fetchPublicOsmChargers,
    fetchOpenChargeMapChargers,
    fetchFromProxy,
    loadStationsForArea,
    geocodeAndFly,
    refreshStations
  };
})(window.CargaMapa = window.CargaMapa || {});
