/**
 * CargaMapa · Parser oficial REVE / NAP (DATEX II XML/JSON, OCPI 2.2, GeoJSON)
 * + Deduplicación espacial O(N) por rejilla geográfica (Grid Hash)
 */
(function (CM) {
  'use strict';

  function mapConnectorStandard(raw) {
    const s = String(raw || '').toLowerCase();
    if (/ccs|combo|t2_combo|t2combo|tesla/.test(s)) return 'CCS2';
    if (s.includes('chademo')) return 'CHAdeMO';
    if (/schuko|domestic|cee_7|type[ef]|household/.test(s)) return 'Schuko';
    return 'Tipo 2';
  }

  function mapDynamicStatus(raw) {
    const s = String(raw || '').toLowerCase();
    if (/^(available|free|libre|operative|operational|ok)$/.test(s)) return 'Libre';
    if (/^(charging|occupied|inuse|ocupado|busy)$/.test(s)) return 'Ocupado';
    if (/^(reserved|reservado|blocked)$/.test(s)) return 'Reservado';
    if (/^(outoforder|outofservice|broken|faulted|inoperative|removed|averiado)$/.test(s)) return 'Averiado';
    return 'Operativo';
  }

  function getByLocalName(parent, localName) {
    if (!parent) return [];
    const target = localName.toLowerCase();
    const all = parent.getElementsByTagName('*');
    const out = [];
    for (let i = 0; i < all.length; i++) {
      if ((all[i].localName || '').toLowerCase() === target) out.push(all[i]);
    }
    return out;
  }

  function firstText(parent, names) {
    for (const name of names) {
      const nodes = getByLocalName(parent, name);
      for (let i = 0; i < nodes.length; i++) {
        const txt = (nodes[i].textContent || '').trim();
        if (txt) return txt;
      }
    }
    return '';
  }

  function defaultTariffForPower(maxKw) {
    return maxKw >= 150 ? 0.52 : (maxKw >= 50 ? 0.45 : 0.36);
  }

  function parseDatex2XmlStatic(xmlText, fallbackCity) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('XML DATEX II no válido.');

    const nowIso = new Date().toISOString();
    return getByLocalName(doc, 'energyInfrastructureSite').map((site, idx) => {
      const siteId = site.getAttribute('id') || `datex-${idx}`;
      const lat = parseFloat(firstText(site, ['latitude']));
      const lng = parseFloat(firstText(site, ['longitude']));
      if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

      const connectors = [];
      let cid = 1;
      getByLocalName(site, 'refillPoint').forEach(rp => {
        const rpId = rp.getAttribute('id') || String(cid);
        const nodes = getByLocalName(rp, 'connector');
        (nodes.length ? nodes : [rp]).forEach(cn => {
          const type = mapConnectorStandard(firstText(cn, ['connectorType', 'connectorFormat', 'standard']));
          let kw = parseFloat(firstText(cn, ['maxPowerAtSocket', 'maximumPower', 'power'])) || (type === 'CCS2' ? 50 : 22);
          if (kw > 1000) kw /= 1000;
          connectors.push({ id: cid++, refId: rpId, type, maxPowerKw: Math.round(kw * 10) / 10, status: 'Operativo' });
        });
      });
      if (!connectors.length) connectors.push({ id: 1, refId: siteId, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });

      const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
      const parsedPrice = parseFloat(firstText(site, ['tariffPrice', 'pricePerKwh', 'rate']).replace(',', '.'));
      const hasPrice = !Number.isNaN(parsedPrice) && parsedPrice >= 0 && parsedPrice <= 3;

      return {
        id: `reve-${siteId}`,
        officialId: siteId,
        name: firstText(site, ['name', 'value']) || `Estación REVE ${siteId}`,
        operator: firstText(site, ['operator', 'organisationName', 'brand']) || 'Operador REVE',
        address: firstText(site, ['roadName', 'street', 'addressLine', 'descriptor']) || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        city: firstText(site, ['town', 'city', 'municipality']) || fallbackCity || 'España',
        lat,
        lng,
        pricePerKwh: hasPrice ? parsedPrice : defaultTariffForPower(maxKw),
        priceEstimated: !hasPrice,
        tariffNote: hasPrice ? 'Tarifa oficial REVE / NAP' : 'Tarifa orientativa NAP',
        idleFee: 'Red oficial AFIR',
        amenities: ['REVE / NAP'],
        connectors,
        isCensus: true,
        isOfficial: true,
        sourceName: 'REVE / NAP',
        sources: ['REVE / NAP'],
        lastUpdated: nowIso
      };
    }).filter(Boolean);
  }

  function parseDatex2XmlDynamic(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('XML dinámico AFIR no válido.');

    const statusById = new Map();
    ['refillPointStatus', 'electricChargingPointStatus', 'energyInfrastructureStationStatus', 'energyInfrastructureSiteStatus']
      .flatMap(tag => getByLocalName(doc, tag))
      .forEach(node => {
        const refNode = getByLocalName(node, 'reference')[0] || getByLocalName(node, 'refillPointReference')[0];
        const refId = refNode?.getAttribute('id') || node.getAttribute('id') || firstText(node, ['id', 'reference']);
        const rawStatus = firstText(node, ['status', 'refillPointStatus', 'availability', 'operationalStatus']);
        if (refId && rawStatus) statusById.set(String(refId), mapDynamicStatus(rawStatus));
      });
    return statusById;
  }

  function parseJsonOfficialFeed(data, fallbackCity) {
    const nowIso = new Date().toISOString();

    // 1. GeoJSON FeatureCollection
    if (data?.type === 'FeatureCollection' && Array.isArray(data.features)) {
      return data.features.map((f, idx) => {
        const [lng, lat] = (f.geometry?.coordinates || []).map(Number);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
        const p = f.properties || {};
        const operator = p.operator || p.operador || p.cpo || p.brand || p.titular || 'Red Oficial';
        const maxKw = Number(p.powerKw || p.potencia_kw || p.potencia || p.maxPowerKw || 22) || 22;
        const type = mapConnectorStandard(p.connector || p.conector || p.tipo_conector || (maxKw >= 50 ? 'CCS2' : 'Tipo 2'));
        const count = Math.min(10, Math.max(1, Number(p.connectors_count || p.num_puntos || p.plazas || p.capacity || 2) || 2));
        const rawPrice = Number(String(p.pricePerKwh ?? p.precio_kwh ?? '').replace(',', '.'));
        const hasPrice = !Number.isNaN(rawPrice) && (p.pricePerKwh !== undefined || p.precio_kwh !== undefined);
        const st = mapDynamicStatus(p.status || p.estado || 'Operativo');

        return {
          id: `reve-${p.id || f.id || idx}`,
          officialId: String(p.id || f.id || idx),
          name: p.name || p.nombre || p.title || `${operator} · Punto oficial`,
          operator,
          address: p.address || p.direccion || p.ubicacion || p.calle || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          city: p.city || p.municipio || p.ciudad || fallbackCity || 'España',
          lat,
          lng,
          pricePerKwh: hasPrice ? rawPrice : defaultTariffForPower(maxKw),
          priceEstimated: !hasPrice,
          tariffNote: hasPrice ? 'Tarifa oficial REVE / NAP' : 'Tarifa orientativa NAP',
          idleFee: 'Feed oficial',
          amenities: ['REVE / NAP'],
          connectors: Array.from({ length: count }, (_, i) => ({ id: i + 1, type, maxPowerKw: maxKw, status: st })),
          isCensus: !p.status && !p.estado,
          isOfficial: true,
          sourceName: 'REVE / NAP',
          sources: ['REVE / NAP'],
          lastUpdated: p.lastUpdated || nowIso
        };
      }).filter(Boolean);
    }

    // 2. OCPI 2.2.1
    const ocpiList = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : null);
    if (ocpiList?.length && (ocpiList[0].evses || ocpiList[0].coordinates)) {
      return ocpiList.map((loc, idx) => {
        const lat = Number(loc.coordinates?.latitude ?? loc.lat);
        const lng = Number(loc.coordinates?.longitude ?? loc.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
        const operator = loc.operator?.name || loc.suboperator?.name || loc.owner?.name || 'Operador OCPI';
        const connectors = [];
        let cid = 1, hasLive = false;

        (loc.evses || []).forEach(evse => {
          const st = mapDynamicStatus(evse.status);
          if (st !== 'Operativo') hasLive = true;
          (evse.connectors || []).forEach(c => {
            let kw = Number(c.max_electric_power) || ((Number(c.max_voltage) * Number(c.max_amperage)) / 1000) || 22;
            if (kw > 1000) kw /= 1000;
            connectors.push({ id: cid++, refId: evse.evse_id || evse.uid || String(cid), type: mapConnectorStandard(c.standard), maxPowerKw: Math.round(kw * 10) / 10, status: st });
          });
        });
        if (!connectors.length) connectors.push({ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });
        const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);

        return {
          id: `reve-${loc.id || idx}`,
          officialId: String(loc.id || idx),
          name: loc.name || `${operator} · ${loc.address || 'Estación'}`,
          operator,
          address: loc.address || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          city: loc.city || fallbackCity || 'España',
          lat,
          lng,
          pricePerKwh: defaultTariffForPower(maxKw),
          priceEstimated: true,
          tariffNote: 'Estándar AFIR / OCPI',
          idleFee: 'Acceso público',
          amenities: Array.isArray(loc.facilities) && loc.facilities.length ? loc.facilities.slice(0, 4) : ['AFIR / OCPI'],
          connectors,
          isCensus: !hasLive,
          isOfficial: true,
          sourceName: hasLive ? 'AFIR / OCPI en vivo' : 'REVE / NAP',
          sources: ['REVE / NAP'],
          lastUpdated: loc.last_updated || nowIso
        };
      }).filter(Boolean);
    }

    // 3. DATEX II JSON o Array JSON estándar
    const sites = data?.energyInfrastructureTablePublication?.energyInfrastructureTable?.[0]?.energyInfrastructureSite
      || data?.energyInfrastructureTable?.[0]?.energyInfrastructureSite
      || data?.energyInfrastructureSite;
    if (Array.isArray(sites)) {
      return sites.map((site, idx) => {
        const lat = Number(site.entrance?.pointByCoordinates?.pointCoordinates?.latitude ?? site.lat);
        const lng = Number(site.entrance?.pointByCoordinates?.pointCoordinates?.longitude ?? site.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
        const siteId = String(site.id || `datex-json-${idx}`);
        const connectors = [];
        let cid = 1;
        (site.energyInfrastructureStation || []).forEach(st => {
          (st.refillPoint || []).forEach(rp => {
            (rp.connector || [rp]).forEach(c => {
              let kw = Number(c.maxPowerAtSocket || c.maximumPower || 22);
              if (kw > 1000) kw /= 1000;
              connectors.push({ id: cid++, refId: rp.id || String(cid), type: mapConnectorStandard(c.connectorType), maxPowerKw: Math.round(kw * 10) / 10, status: 'Operativo' });
            });
          });
        });
        if (!connectors.length) connectors.push({ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });
        const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);

        return {
          id: `reve-${siteId}`,
          officialId: siteId,
          name: site.name?.values?.[0]?.value || site.name || `Estación REVE ${siteId}`,
          operator: site.operator?.name?.values?.[0]?.value || site.operator?.name || 'Operador REVE',
          address: site.address || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          city: site.city || fallbackCity || 'España',
          lat,
          lng,
          pricePerKwh: defaultTariffForPower(maxKw),
          priceEstimated: true,
          tariffNote: 'Feed oficial DATEX II / NAP',
          idleFee: 'Red pública AFIR',
          amenities: ['DATEX II · NAP'],
          connectors,
          isCensus: true,
          isOfficial: true,
          sourceName: 'REVE / NAP',
          sources: ['REVE / NAP'],
          lastUpdated: nowIso
        };
      }).filter(Boolean);
    }

    if (Array.isArray(data)) {
      return data.map((s, idx) => ({
        id: s.id || `reve-flat-${idx}`,
        officialId: String(s.officialId || s.id || idx),
        name: s.name || s.nombre || 'Estación oficial',
        operator: s.operator || s.operador || 'Operador',
        address: s.address || s.direccion || '',
        city: s.city || s.ciudad || fallbackCity || 'España',
        lat: Number(s.lat ?? s.latitude),
        lng: Number(s.lng ?? s.lon ?? s.longitude),
        pricePerKwh: Number(s.pricePerKwh ?? 0.45),
        priceEstimated: s.pricePerKwh === undefined,
        tariffNote: s.tariffNote || 'Feed oficial',
        idleFee: s.idleFee || 'Acceso público',
        amenities: Array.isArray(s.amenities) ? s.amenities : [],
        connectors: Array.isArray(s.connectors) && s.connectors.length ? s.connectors : [{ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' }],
        isCensus: Boolean(s.isCensus ?? true),
        isOfficial: true,
        sourceName: 'REVE / NAP',
        sources: ['REVE / NAP'],
        lastUpdated: s.lastUpdated || nowIso
      })).filter(s => !Number.isNaN(s.lat) && !Number.isNaN(s.lng));
    }

    throw new Error('Formato no reconocido (admite DATEX II XML/JSON, OCPI 2.2 y GeoJSON).');
  }

  function parseOfficialPayload(rawText, fallbackCity) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return [];
    return trimmed.startsWith('<')
      ? parseDatex2XmlStatic(trimmed, fallbackCity)
      : parseJsonOfficialFeed(JSON.parse(trimmed), fallbackCity);
  }

  /**
   * Fusión y deduplicación O(N) mediante rejilla espacial (~110m por celda).
   * Evita el coste cuadrático O(N^2) al fusionar áreas metropolitanas grandes (>1.000 estaciones).
   */
  function mergeAndDeduplicateStations(reveStations = [], osmStations = [], ocmStations = []) {
    const merged = [];
    const byId = new Map();
    const grid = new Map(); // "gx,gy" -> Station[]
    const CELL = 0.001; // ~111m
    const { haversineKm } = CM.utils;

    function addOrMerge(candidate, sourceTag) {
      if (!candidate || Number.isNaN(candidate.lat) || Number.isNaN(candidate.lng)) return;
      if (byId.has(candidate.id)) return;

      const gx = Math.floor(candidate.lat / CELL);
      const gy = Math.floor(candidate.lng / CELL);
      const candOp = (candidate.operator || '').toLowerCase();
      let match = null;

      // Buscar solo en las 9 celdas vecinas (O(1) amortizado)
      outer: for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const bucket = grid.get(`${gx + dx},${gy + dy}`);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const ex = bucket[i];
            const distM = haversineKm(ex.lat, ex.lng, candidate.lat, candidate.lng) * 1000;
            if (distM <= 28 || (distM <= 55 && (ex.operator || '').toLowerCase() === candOp)) {
              match = ex;
              break outer;
            }
          }
        }
      }

      const candSources = Array.isArray(candidate.sources) ? candidate.sources : [sourceTag];

      if (!match) {
        const copy = { ...candidate, sources: [...new Set(candSources)] };
        merged.push(copy);
        byId.set(copy.id, copy);
        const key = `${gx},${gy}`;
        const bucket = grid.get(key);
        if (bucket) bucket.push(copy);
        else grid.set(key, [copy]);
        return;
      }

      const combinedSources = [...new Set([...(match.sources || [match.sourceName]), ...candSources])];
      match.sources = combinedSources;
      match.sourceName = combinedSources.join(' + ');

      if ((!match.address || match.address.startsWith('Coord.')) && candidate.address && !candidate.address.startsWith('Coord.')) {
        match.address = candidate.address;
      }
      if (match.priceEstimated && !candidate.priceEstimated) {
        match.pricePerKwh = candidate.pricePerKwh;
        match.priceEstimated = false;
        match.tariffNote = candidate.tariffNote;
      }
      if ((match.connectors?.length || 0) <= 1 && (candidate.connectors?.length || 0) > (match.connectors?.length || 0)) {
        match.connectors = candidate.connectors;
      }
      if (!match.sourceUrl && candidate.sourceUrl) match.sourceUrl = candidate.sourceUrl;
      if (candidate.amenities?.length) {
        match.amenities = [...new Set([...(match.amenities || []), ...candidate.amenities])].slice(0, 6);
      }
    }

    for (let i = 0; i < reveStations.length; i++) addOrMerge(reveStations[i], 'REVE / NAP');
    for (let i = 0; i < osmStations.length; i++) addOrMerge(osmStations[i], 'OpenStreetMap');
    for (let i = 0; i < ocmStations.length; i++) addOrMerge(ocmStations[i], 'Open Charge Map');

    return merged;
  }

  CM.reveParser = {
    mapConnectorStandard,
    mapDynamicStatus,
    parseDatex2XmlDynamic,
    parseOfficialPayload,
    mergeAndDeduplicateStations
  };
})(window.CargaMapa = window.CargaMapa || {});
