/**
 * CargaMapa · Orquestador Ligero de Datos Públicos (Centro + Extraradio por Bounding Box)
 */
(function (CM) {
  'use strict';

  let activeFetchController = null;
  const osmBoxCache = new Map();
  const ocmBoxCache = new Map();
  let reveRemoteCache = { url: '', ts: 0, stations: [] };

  const OPERATOR_RULES = [
    ['iberdrola', 'Iberdrola'],
    ['endesa|enel', 'Endesa X Way'],
    ['repsol|waylet|ibil', 'Repsol Waylet'],
    ['zunder|easycharger', 'Zunder'],
    ['tesla', 'Tesla Supercharger'],
    ['ionity', 'Ionity'],
    ['wenea', 'Wenea'],
    ['acciona', 'Acciona Recarga'],
    ['allego', 'Allego'],
    ['mercadona', 'Mercadona'],
    ['lidl', 'Lidl'],
    ['total', 'TotalEnergies'],
    ['power\\s?dot', 'Powerdot'],
    ['telpark|empark', 'Telpark'],
    ['endolla|^amb$|b:sm', 'Endolla Barcelona'],
    ['\\bemt\\b', 'EMT Madrid'],
    ['\\bbp\\b|bp pulse', 'BP pulse']
  ].map(([pat, label]) => [new RegExp(pat, 'i'), label]);

  function abortPendingFetch() {
    if (activeFetchController) {
      activeFetchController.abort();
      activeFetchController = null;
    }
  }

  function normalizeOperator(tags) {
    const raw = (tags.operator || tags.brand || tags.network || '').trim();
    if (!raw) return 'Red Pública';
    for (let i = 0; i < OPERATOR_RULES.length; i++) {
      if (OPERATOR_RULES[i][0].test(raw)) return OPERATOR_RULES[i][1];
    }
    return raw.length > 26 ? raw.slice(0, 24) + '…' : raw;
  }

  function parsePowerKw(rawVal, fallbackKw) {
    if (!rawVal) return fallbackKw;
    const parts = String(rawVal).replace(',', '.').split(/[;|/]/);
    let best = 0;
    for (let i = 0; i < parts.length; i++) {
      const m = parts[i].match(/(\d+(?:\.\d+)?)\s*(kw|w|kva)?/i);
      if (m) {
        let num = parseFloat(m[1]);
        if ((m[2] || '').toLowerCase() === 'w' || num > 1000) num /= 1000;
        if (num > best && num <= 1000) best = num;
      }
    }
    return best > 0 ? Math.round(best * 10) / 10 : fallbackKw;
  }

  function estimateOperatorTariff(operator, maxPowerKw, tags) {
    if (tags.fee === 'no' || tags.fee === 'free' || tags.charge === '0' || /\b(gratis|free|gratuito)\b/i.test(tags.charge || '')) {
      return { pricePerKwh: 0, priceEstimated: false, tariffNote: 'Recarga gratuita' };
    }
    if (tags.charge) {
      const m = String(tags.charge).replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(?:€|eur)/i);
      if (m) {
        const parsed = parseFloat(m[1]);
        if (parsed >= 0 && parsed <= 2.5) return { pricePerKwh: parsed, priceEstimated: false, tariffNote: `Tarifa: ${tags.charge}` };
      }
    }
    const opBase = {
      'Mercadona': 0.25, 'Lidl': 0.35, 'Endolla Barcelona': 0.35, 'EMT Madrid': 0.35,
      'Acciona Recarga': 0.34, 'Tesla Supercharger': 0.39, 'Telpark': 0.39,
      'Endesa X Way': maxPowerKw >= 50 ? 0.45 : 0.39, 'Wenea': maxPowerKw >= 50 ? 0.46 : 0.39,
      'Iberdrola': maxPowerKw >= 150 ? 0.54 : (maxPowerKw >= 50 ? 0.45 : 0.39),
      'Repsol Waylet': maxPowerKw >= 150 ? 0.54 : 0.47, 'TotalEnergies': 0.45,
      'Powerdot': 0.49, 'Zunder': maxPowerKw >= 150 ? 0.53 : 0.45,
      'Allego': 0.58, 'BP pulse': 0.55, 'Ionity': 0.65
    };
    return {
      pricePerKwh: opBase[operator] ?? (maxPowerKw >= 150 ? 0.52 : (maxPowerKw >= 50 ? 0.45 : 0.36)),
      priceEstimated: true,
      tariffNote: 'Tarifa orientativa según operador'
    };
  }

  function parseOsmElement(el, fallbackCity, nowIso) {
    const tags = el.tags || {};
    if (tags.access === 'private' || tags.access === 'no' || tags.motorcar === 'no') return null;
    const hasCarSockets = Boolean(tags['socket:type2'] || tags['socket:type2_cable'] || tags['socket:type2_combo'] || tags['socket:chademo'] || tags['socket:tesla_supercharger']);
    if ((tags.bicycle === 'yes' || tags.bicycle === 'designated') && tags.motorcar !== 'yes' && !hasCarSockets) return null;

    const lat = Number(el.lat ?? el.center?.lat);
    const lng = Number(el.lon ?? el.center?.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

    const operator = normalizeOperator(tags);
    const isBroken = /^(broken|closed|out_of_order|non_operational)$/i.test(tags.operational_status || '') || Boolean(tags['disused:amenity']) || tags.construction === 'yes';
    const connStatus = isBroken ? 'Fuera de servicio' : ((tags.access === 'customers' || tags.access === 'permissive') ? 'Solo clientes' : 'Operativo');
    const stationMaxKw = parsePowerKw(tags['charging_station:output'] || tags.output, 0);

    const defs = [
      [['socket:type2_combo', 'socket:ccs', 'socket:tesla_supercharger_ccs', 'socket:tesla_supercharger'], 'CCS2', operator === 'Tesla Supercharger' ? 250 : (operator === 'Ionity' ? 350 : 100)],
      [['socket:type2', 'socket:type2_cable'], 'Tipo 2', 22],
      [['socket:chademo'], 'CHAdeMO', 50],
      [['socket:schuko', 'socket:cee_blue', 'socket:typee'], 'Schuko', 3.7]
    ];

    const connectors = [];
    let cid = 1;
    for (let d = 0; d < defs.length; d++) {
      const [keys, type, defKw] = defs[d];
      let count = 0, kw = 0;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        if (tags[key] && tags[key] !== 'no' && tags[key] !== '0') {
          const n = parseInt(tags[key], 10);
          count += Number.isNaN(n) ? 1 : Math.max(1, n);
        }
        if (tags[`${key}:output`]) kw = Math.max(kw, parsePowerKw(tags[`${key}:output`], 0));
      }
      if (count > 0) {
        const finalKw = kw || stationMaxKw || defKw;
        for (let i = 0, lim = Math.min(count, 10); i < lim; i++) {
          connectors.push({ id: cid++, type, maxPowerKw: finalKw, status: connStatus });
        }
      }
    }
    if (!connectors.length) {
      const cap = Math.min(8, Math.max(1, parseInt(tags.capacity, 10) || 2));
      const fast = ['Tesla Supercharger', 'Ionity', 'Zunder'].includes(operator) || stationMaxKw >= 50;
      for (let i = 0; i < cap; i++) {
        connectors.push({ id: cid++, type: fast ? 'CCS2' : 'Tipo 2', maxPowerKw: stationMaxKw || (fast ? 120 : 22), status: connStatus });
      }
    }

    const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
    const tariff = estimateOperatorTariff(operator, maxKw, tags);
    const street = tags['addr:street']
      ? `${tags['addr:street']}${tags['addr:housenumber'] ? ' ' + tags['addr:housenumber'] : ''}`
      : (tags['addr:place'] || tags.location || tags.description || '');
    const city = tags['addr:city'] || tags['addr:town'] || tags['addr:municipality'] || fallbackCity || 'España';

    const amenities = [];
    if (tags.opening_hours === '24/7') amenities.push('24h');
    if (tags.covered === 'yes' || tags.parking === 'underground') amenities.push('Techo');
    if (tags.parking || tags.access === 'customers') amenities.push('Parking');
    if (tags['payment:contactless'] === 'yes' || tags['payment:credit_cards'] === 'yes') amenities.push('Tarjeta');

    return {
      id: `osm-${el.type}-${el.id}`,
      name: tags.name || tags['name:es'] || (street ? `${operator} · ${street}` : `Punto ${operator}`),
      operator,
      address: street || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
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

  function clampBox(box) {
    // Limitar amplitud máxima por consulta a ~0.65° (~70 km) para respuestas rápidas (<1s)
    const cLat = (box.s + box.n) / 2;
    const cLng = (box.w + box.e) / 2;
    const halfLat = Math.min(0.32, Math.max(0.03, (box.n - box.s) / 2));
    const halfLng = Math.min(0.40, Math.max(0.04, (box.e - box.w) / 2));
    return {
      s: +(cLat - halfLat).toFixed(3),
      w: +(cLng - halfLng).toFixed(3),
      n: +(cLat + halfLat).toFixed(3),
      e: +(cLng + halfLng).toFixed(3)
    };
  }

  async function getOfficialReveNapForBox(box, forceRefresh = false) {
    const { reveConfig } = CM.state;
    const collected = [...(reveConfig.localStations || [])];
    const url = (reveConfig.staticUrl || '').trim();

    if (url) {
      if (!forceRefresh && reveRemoteCache.url === url && Date.now() - reveRemoteCache.ts < 15 * 60 * 1000) {
        collected.push(...reveRemoteCache.stations);
      } else {
        const headers = {};
        if (reveConfig.authHeader && reveConfig.authValue) headers[reveConfig.authHeader] = reveConfig.authValue;
        const res = await CM.live.smartFetch(url, headers);
        if (!res.ok) throw new Error(`Feed REVE/NAP HTTP ${res.status}`);
        const parsed = CM.reveParser.parseOfficialPayload(await res.text(), CM.state.center.label);
        reveRemoteCache = { url, ts: Date.now(), stations: parsed };
        collected.push(...parsed);
      }
    }

    if (!collected.length) return [];
    return collected.filter(s => s.lat >= box.s - 0.05 && s.lat <= box.n + 0.05 && s.lng >= box.w - 0.05 && s.lng <= box.e + 0.05);
  }

  async function queryOsmBox(box, forceRefresh = false, signal = null) {
    const bboxStr = `${box.s},${box.w},${box.n},${box.e}`;
    const cached = osmBoxCache.get(bboxStr);
    if (!forceRefresh && cached && Date.now() - cached.ts < CM.config.CACHE_TTL_MS) {
      return cached.stations;
    }

    // nwr = node + way + relation; límite de 1200 cubre centro + todo el extraradio metropolitano
    const query = `[out:json][timeout:18];nwr["amenity"="charging_station"](${bboxStr});out center tags 1200;`;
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
          new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Overpass')), 12000))
        ]);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const nowIso = new Date().toISOString();
        const parsed = (json.elements || [])
          .map(el => parseOsmElement(el, CM.state.center.label, nowIso))
          .filter(Boolean);

        osmBoxCache.set(bboxStr, { ts: Date.now(), stations: parsed });
        return parsed;
      } catch (err) {
        if (signal?.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('Sin respuesta de Overpass');
  }

  async function queryOcmBox(box, forceRefresh = false, signal = null) {
    const apiKey = (CM.state.ocmApiKey || CM.config.DEFAULT_OCM_API_KEY || '').trim();
    if (!apiKey) return [];

    // boundingbox=(top_left_lat,top_left_lng),(bottom_right_lat,bottom_right_lng) evita el sesgo al centro urbano
    const ocmBBox = `(${box.n},${box.w}),(${box.s},${box.e})`;
    const cacheKey = `${ocmBBox}|${apiKey.slice(0, 8)}`;
    const cached = ocmBoxCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.ts < CM.config.CACHE_TTL_MS) {
      return cached.stations;
    }

    const params = new URLSearchParams({
      output: 'json',
      boundingbox: ocmBBox,
      maxresults: '500',
      compact: 'false',
      verbose: 'false',
      key: apiKey
    });

    const res = await fetch(`https://api.openchargemap.io/v3/poi/?${params.toString()}`, {
      signal: signal || undefined
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new Error('API Key de Open Charge Map no válida.');
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Respuesta inesperada de Open Charge Map');

    const nowIso = new Date().toISOString();
    const parsed = data.map(item => {
      const addr = item.AddressInfo || {};
      const operator = normalizeOperator({ operator: item.OperatorInfo?.Title || '' });
      const isOp = item.StatusType ? item.StatusType.IsOperational !== false : true;
      const usageTitle = item.UsageType?.Title || '';
      const isCust = /private|staff|visitors|customers|clientes/i.test(usageTitle);

      const connectors = [];
      let cid = 1;
      (item.Connections || []).forEach(c => {
        const title = `${c.ConnectionType?.Title || ''} ${c.ConnectionType?.FormalName || ''}`.toLowerCase();
        const tid = Number(c.ConnectionTypeID);
        let type = 'Tipo 2';
        if (title.includes('ccs') || title.includes('combo') || tid === 33 || tid === 32 || tid === 27) type = 'CCS2';
        else if (title.includes('chademo') || tid === 2) type = 'CHAdeMO';
        else if (title.includes('schuko') || title.includes('cee 7') || tid === 28 || tid === 13) type = 'Schuko';

        let rawKw = Number(c.PowerKW) || ((Number(c.Voltage) * Number(c.Amps)) / 1000);
        const kw = Math.round((rawKw || (type === 'CCS2' ? 50 : 22)) * 10) / 10;
        const cOp = c.StatusType ? c.StatusType.IsOperational !== false : isOp;
        const st = !cOp ? 'Fuera de servicio' : (isCust ? 'Solo clientes' : 'Operativo');

        for (let i = 0, qty = Math.min(10, Math.max(1, Number(c.Quantity) || 1)); i < qty; i++) {
          connectors.push({ id: cid++, type, maxPowerKw: kw, status: st });
        }
      });
      if (!connectors.length) {
        const st = !isOp ? 'Fuera de servicio' : (isCust ? 'Solo clientes' : 'Operativo');
        for (let i = 0, n = Math.min(6, Math.max(1, Number(item.NumberOfPoints) || 1)); i < n; i++) {
          connectors.push({ id: i + 1, type: 'Tipo 2', maxPowerKw: 22, status: st });
        }
      }

      const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
      const costRaw = (item.UsageCost || '').trim();
      const isFree = (item.UsageType?.IsPayAtLocation === false && /\b(free|gratis|gratuito|0,00|0\.00|sin coste)\b/i.test(costRaw))
        || /^(free|gratis|gratuito|0([.,]00)?\s*€?)$/i.test(costRaw);
      const tariff = estimateOperatorTariff(operator, maxKw, { charge: costRaw, fee: isFree ? 'no' : 'yes' });

      const amenities = [];
      if (item.UsageType?.IsMembershipRequired === false) amenities.push('Sin suscripción');
      if (item.UsageType?.IsPayAtLocation) amenities.push('Pago en punto');

      return {
        id: `ocm-${item.ID}`,
        name: addr.Title || `${operator} · Punto de recarga`,
        operator,
        address: [addr.AddressLine1, addr.AddressLine2].filter(Boolean).join(', ') || addr.Town || 'Dirección pública',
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

    ocmBoxCache.set(cacheKey, { ts: Date.now(), stations: parsed });
    return parsed;
  }

  function integrateIntoPool(reveList, osmList, ocmList, appendToExisting) {
    const state = CM.state;
    let combined;
    if (appendToExisting && state.stations.length > 0 && !state.isDemo) {
      const prevOfficial = state.stations.filter(s => s.isOfficial);
      const prevRest = state.stations.filter(s => !s.isOfficial);
      combined = CM.reveParser.mergeAndDeduplicateStations(
        [...reveList, ...prevOfficial],
        [...osmList, ...prevRest],
        ocmList
      );
    } else {
      combined = CM.reveParser.mergeAndDeduplicateStations(reveList, osmList, ocmList);
    }

    // Podar estaciones muy lejanas solo si el pool supera MAX_POOL_STATIONS (mantiene memoria ligera)
    const maxPool = CM.config.MAX_POOL_STATIONS || 1800;
    if (combined.length > maxPool) {
      const { lat, lng } = state.center;
      combined.sort((a, b) => CM.utils.haversineKm(lat, lng, a.lat, a.lng) - CM.utils.haversineKm(lat, lng, b.lat, b.lng));
      combined = combined.slice(0, maxPool);
    }
    state.stations = combined;
  }

  async function loadBoxInternal(rawBox, { forceRefresh = false, append = false } = {}) {
    const state = CM.state;
    const box = clampBox(rawBox);

    if (state.sourceMode === 'custom' && state.apiConfig.url) {
      await fetchFromProxy(state.apiConfig);
      return true;
    }
    if (state.sourceMode === 'demo') {
      CM.ui.applyFiltersAndRender();
      return true;
    }

    abortPendingFetch();
    const controller = new AbortController();
    activeFetchController = controller;

    CM.ui.setLoadingState(true, append ? 'Ampliando zona...' : `Cargando ${state.center.label || 'área'}...`);

    const wantReve = state.sourceMode === 'hybrid';
    const wantOsm = state.sourceMode === 'hybrid' || state.sourceMode === 'osm';
    const wantOcm = state.sourceMode === 'ocm' || (state.sourceMode === 'hybrid' && state.includeOcmInHybrid);

    const [reveRes, osmRes, ocmRes] = await Promise.allSettled([
      wantReve ? getOfficialReveNapForBox(box, forceRefresh) : Promise.resolve([]),
      wantOsm ? queryOsmBox(box, forceRefresh, controller.signal) : Promise.resolve([]),
      wantOcm ? queryOcmBox(box, forceRefresh, controller.signal) : Promise.resolve([])
    ]);

    if (controller.signal.aborted) return false;
    CM.ui.setLoadingState(false);

    const reveList = reveRes.status === 'fulfilled' ? reveRes.value : [];
    const osmList = osmRes.status === 'fulfilled' ? osmRes.value : [];
    const ocmList = ocmRes.status === 'fulfilled' ? ocmRes.value : [];

    // Si OCM falló estando en modo 'ocm' puro, hacer fallback transparente a OSM
    if (state.sourceMode === 'ocm' && ocmRes.status === 'rejected') {
      CM.ui.showToast(`OCM no disponible (${ocmRes.reason?.message}). Usando OpenStreetMap.`, 'warning');
      state.sourceMode = 'osm';
      return loadBoxInternal(box, { forceRefresh, append });
    }

    const allFailed = (!wantOsm || osmRes.status === 'rejected') && (!wantOcm || ocmRes.status === 'rejected') && reveList.length === 0;
    if (allFailed && state.stations.length === 0) {
      state.stations = CM.demo.buildSimulatedStations();
      state.sourceMode = 'demo';
      state.isDemo = true;
      CM.ui.updateModeBadge();
      CM.ui.applyFiltersAndRender();
      CM.ui.showToast('Sin conexión a fuentes públicas. Mostrando respaldo local.', 'warning');
      return false;
    }

    integrateIntoPool(reveList, osmList, ocmList, append);
    state.isDemo = false;
    state.lastFetchedBBox = box;
    state.lastFetchedCenter = { lat: (box.s + box.n) / 2, lng: (box.w + box.e) / 2 };
    CM.ui.updateModeBadge();
    CM.ui.applyFiltersAndRender();
    return true;
  }

  async function loadStationsForArea(lat, lng, radiusKm = 20, forceRefresh = false) {
    const box = CM.utils.buildBBoxObj(lat, lng, radiusKm);
    return loadBoxInternal(box, { forceRefresh, append: false });
  }

  async function loadViewportBounds(boundsObj, forceRefresh = false) {
    return loadBoxInternal(boundsObj, { forceRefresh, append: !forceRefresh });
  }

  async function fetchHybridStaticChargers(lat, lng, radiusKm = 20, forceRefresh = false) {
    CM.state.sourceMode = 'hybrid';
    return loadStationsForArea(lat, lng, radiusKm, forceRefresh);
  }

  async function fetchPublicOsmChargers(lat, lng, radiusKm = 20, forceRefresh = false) {
    CM.state.sourceMode = 'osm';
    return loadStationsForArea(lat, lng, radiusKm, forceRefresh);
  }

  async function fetchOpenChargeMapChargers(lat, lng, radiusKm = 20, forceRefresh = false) {
    CM.state.sourceMode = 'ocm';
    return loadStationsForArea(lat, lng, radiusKm, forceRefresh);
  }

  async function fetchFromProxy(config) {
    const state = CM.state;
    try {
      const headers = {};
      if (config.headerName && config.headerValue) headers[config.headerName] = config.headerValue;
      const res = await CM.live.smartFetch(config.url, headers);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.stations = CM.reveParser.parseOfficialPayload(await res.text(), state.center.label);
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

  async function geocodeAndFly(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) return;
    CM.ui.setLoadingState(true, `Buscando "${q}"...`);
    try {
      const params = new URLSearchParams({ format: 'json', q, limit: '1', addressdetails: '1' });
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
        headers: { 'Accept-Language': 'es' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const results = await res.json();
      if (!results?.length) {
        CM.ui.setLoadingState(false);
        CM.ui.showToast(`No se encontró "${q}".`, 'warning');
        return;
      }

      const hit = results[0];
      const lat = Number(hit.lat), lng = Number(hit.lon);
      const shortName = hit.address?.city || hit.address?.town || hit.address?.municipality || hit.address?.village || hit.name || q;

      CM.ui.clearSearchInputs();
      CM.state.center = { lat, lng, label: shortName, radiusKm: 16 };
      CM.ui.renderCityPills();
      if (window.innerWidth < 1024) CM.ui.setMobileView('map');
      CM.map.flyToArea(lat, lng, 12, 0.85);
      await loadStationsForArea(lat, lng, 16, false);
      CM.ui.showToast(`Mostrando ${shortName} y alrededores`, 'success');
    } catch (err) {
      CM.ui.setLoadingState(false);
      CM.ui.showToast(`Error al buscar: ${err.message}`, 'error');
    }
  }

  async function refreshStations() {
    const state = CM.state;
    if (['hybrid', 'osm', 'ocm'].includes(state.sourceMode)) {
      const box = CM.map.getCurrentBox() || CM.utils.buildBBoxObj(state.center.lat, state.center.lng, state.center.radiusKm || 20);
      const ok = await loadBoxInternal(box, { forceRefresh: true, append: false });
      if (ok) CM.ui.showToast(`Zona actualizada (${state.stations.length} estaciones)`, 'success');
      return;
    }
    if (state.sourceMode === 'custom' && state.apiConfig.url) {
      CM.ui.setLoadingState(true, 'Actualizando...');
      await fetchFromProxy(state.apiConfig);
      CM.ui.setLoadingState(false);
      return;
    }
    state.stations = CM.demo.buildSimulatedStations();
    CM.ui.applyFiltersAndRender();
    CM.ui.showToast('Datos demo actualizados', 'success');
  }

  CM.api = {
    abortPendingFetch,
    fetchHybridStaticChargers,
    fetchPublicOsmChargers,
    fetchOpenChargeMapChargers,
    fetchFromProxy,
    loadStationsForArea,
    loadViewportBounds,
    geocodeAndFly,
    refreshStations
  };
})(window.CargaMapa = window.CargaMapa || {});
