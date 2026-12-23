/**
 * CargaMapa · Parser oficial REVE / NAP (DATEX II v3 XML/JSON, OCPI 2.2 y GeoJSON)
 * + Motor de fusión espacial y deduplicación (Oficial REVE/NAP > OSM > OCM)
 */
(function (CM) {
  'use strict';

  function mapConnectorStandard(raw) {
    const s = String(raw || '').toLowerCase();
    if (s.includes('ccs') || s.includes('combo') || s.includes('iec_62196_t2_combo') || s.includes('iec62196t2combo') || s.includes('tesla')) {
      return 'CCS2';
    }
    if (s.includes('chademo')) return 'CHAdeMO';
    if (s.includes('schuko') || s.includes('domestic') || s.includes('cee_7') || s.includes('typee') || s.includes('typef')) {
      return 'Schuko';
    }
    return 'Tipo 2';
  }

  function mapDynamicStatus(raw) {
    const s = String(raw || '').toLowerCase();
    if (['available', 'free', 'libre', 'operative', 'operational', 'ok'].includes(s)) return 'Libre';
    if (['charging', 'occupied', 'inuse', 'ocupado', 'busy'].includes(s)) return 'Ocupado';
    if (['reserved', 'reservado', 'blocked'].includes(s)) return 'Reservado';
    if (['outoforder', 'outofservice', 'broken', 'faulted', 'inoperative', 'removed', 'averiado', 'unknown'].includes(s)) {
      return s === 'unknown' ? 'Operativo' : 'Averiado';
    }
    return 'Operativo';
  }

  // Utilidades XML independientes de prefijos de espacio de nombres (DATEX II v3)
  function getByLocalName(parent, localName) {
    if (!parent) return [];
    const target = localName.toLowerCase();
    const all = parent.getElementsByTagName('*');
    const out = [];
    for (let i = 0; i < all.length; i++) {
      if ((all[i].localName || '').toLowerCase() === target) {
        out.push(all[i]);
      }
    }
    return out;
  }

  function firstText(parent, names) {
    for (const name of names) {
      const nodes = getByLocalName(parent, name);
      for (const n of nodes) {
        const txt = (n.textContent || '').trim();
        if (txt) return txt;
      }
    }
    return '';
  }

  function parseDatex2XmlStatic(xmlText, fallbackCity) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('El XML DATEX II no es válido.');
    }

    const nowIso = new Date().toISOString();
    const sites = getByLocalName(doc, 'energyInfrastructureSite');
    const stations = [];

    sites.forEach((site, idx) => {
      const siteId = site.getAttribute('id') || `datex-site-${idx}`;
      const latStr = firstText(site, ['latitude']);
      const lngStr = firstText(site, ['longitude']);
      const lat = parseFloat(latStr);
      const lng = parseFloat(lngStr);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;

      const name = firstText(site, ['name', 'value']) || `Estación REVE ${siteId}`;
      const operatorRaw = firstText(site, ['operator', 'organisationName', 'brand']) || 'Operador REVE';
      const address = firstText(site, ['roadName', 'street', 'addressLine', 'descriptor']) || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      const city = firstText(site, ['town', 'city', 'municipality']) || fallbackCity || 'España';

      const refillPoints = getByLocalName(site, 'refillPoint');
      const connectors = [];
      let cid = 1;

      refillPoints.forEach(rp => {
        const rpId = rp.getAttribute('id') || String(cid);
        const connNodes = getByLocalName(rp, 'connector');
        const list = connNodes.length > 0 ? connNodes : [rp];
        list.forEach(cNode => {
          const cType = mapConnectorStandard(firstText(cNode, ['connectorType', 'connectorFormat', 'standard']));
          const rawPower = parseFloat(firstText(cNode, ['maxPowerAtSocket', 'maximumPower', 'power']));
          let kw = Number.isNaN(rawPower) ? (cType === 'CCS2' ? 50 : 22) : rawPower;
          if (kw > 1000) kw = Math.round((kw / 1000) * 10) / 10;
          connectors.push({
            id: cid++,
            refId: rpId,
            type: cType,
            maxPowerKw: Math.round(kw * 10) / 10,
            status: 'Operativo'
          });
        });
      });

      if (connectors.length === 0) {
        connectors.push({ id: 1, refId: siteId, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });
      }

      const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
      const priceStr = firstText(site, ['tariffPrice', 'pricePerKwh', 'rate']);
      const parsedPrice = parseFloat(String(priceStr).replace(',', '.'));
      const hasPrice = !Number.isNaN(parsedPrice) && parsedPrice >= 0 && parsedPrice <= 3;

      stations.push({
        id: `reve-${siteId}`,
        officialId: siteId,
        name,
        operator: operatorRaw,
        address,
        city,
        lat,
        lng,
        pricePerKwh: hasPrice ? parsedPrice : (maxKw >= 150 ? 0.52 : (maxKw >= 50 ? 0.45 : 0.36)),
        priceEstimated: !hasPrice,
        tariffNote: hasPrice ? 'Tarifa oficial REVE / NAP' : 'Tarifa orientativa (feed estático NAP)',
        idleFee: 'Red oficial AFIR / NAP',
        amenities: ['Feed Oficial REVE/NAP'],
        connectors,
        isCensus: true,
        isOfficial: true,
        sourceName: 'REVE / NAP',
        sources: ['REVE / NAP'],
        lastUpdated: nowIso
      });
    });

    return stations;
  }

  function parseDatex2XmlDynamic(xmlText) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('El XML dinámico AFIR / DATEX II no es válido.');
    }

    const statusById = new Map();
    const statusNodes = [
      ...getByLocalName(doc, 'refillPointStatus'),
      ...getByLocalName(doc, 'electricChargingPointStatus'),
      ...getByLocalName(doc, 'energyInfrastructureStationStatus'),
      ...getByLocalName(doc, 'energyInfrastructureSiteStatus')
    ];

    statusNodes.forEach(node => {
      const refNode = getByLocalName(node, 'reference')[0] || getByLocalName(node, 'refillPointReference')[0];
      const refId = refNode?.getAttribute('id') || node.getAttribute('id') || firstText(node, ['id', 'reference']);
      const rawStatus = firstText(node, ['status', 'refillPointStatus', 'availability', 'operationalStatus']);
      if (refId && rawStatus) {
        statusById.set(String(refId), mapDynamicStatus(rawStatus));
      }
    });

    return statusById;
  }

  function parseJsonOfficialFeed(data, fallbackCity) {
    const nowIso = new Date().toISOString();

    // 1. GeoJSON FeatureCollection (datos.gob.es / portales municipales / exportaciones REVE)
    if (data && data.type === 'FeatureCollection' && Array.isArray(data.features)) {
      return data.features.map((f, idx) => {
        const coords = f.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

        const p = f.properties || {};
        const operator = p.operator || p.operador || p.cpo || p.brand || p.titular || 'Red Oficial';
        const name = p.name || p.nombre || p.title || p.estacion || `${operator} · Punto oficial`;
        const address = p.address || p.direccion || p.ubicacion || p.calle || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        const city = p.city || p.municipio || p.ciudad || p.localidad || fallbackCity || 'España';
        const maxKw = Number(p.powerKw || p.potencia_kw || p.potencia || p.maxPowerKw || 22) || 22;
        const connType = mapConnectorStandard(p.connector || p.conector || p.tipo_conector || (maxKw >= 50 ? 'CCS2' : 'Tipo 2'));
        const count = Math.min(10, Math.max(1, Number(p.connectors_count || p.num_puntos || p.plazas || p.capacity || 2) || 2));
        const rawPrice = Number(String(p.pricePerKwh ?? p.precio_kwh ?? '').replace(',', '.'));
        const hasPrice = !Number.isNaN(rawPrice) && p.pricePerKwh !== undefined;

        const connectors = Array.from({ length: count }, (_, i) => ({
          id: i + 1,
          type: connType,
          maxPowerKw: maxKw,
          status: mapDynamicStatus(p.status || p.estado || 'Operativo')
        }));

        return {
          id: `reve-${p.id || f.id || idx}`,
          officialId: String(p.id || f.id || idx),
          name,
          operator,
          address,
          city,
          lat,
          lng,
          pricePerKwh: hasPrice ? rawPrice : (maxKw >= 150 ? 0.52 : (maxKw >= 50 ? 0.45 : 0.36)),
          priceEstimated: !hasPrice,
          tariffNote: hasPrice ? 'Tarifa oficial REVE / NAP' : 'Tarifa orientativa (datos abiertos)',
          idleFee: 'Feed oficial',
          amenities: ['Datos Oficiales NAP/REVE'],
          connectors,
          isCensus: !p.status && !p.estado,
          isOfficial: true,
          sourceName: 'REVE / NAP',
          sources: ['REVE / NAP'],
          lastUpdated: p.lastUpdated || nowIso
        };
      }).filter(Boolean);
    }

    // 2. OCPI 2.2.1 (locations array o { data: locations[] })
    const ocpiList = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : null);
    if (ocpiList && ocpiList.length > 0 && (ocpiList[0].evses || ocpiList[0].coordinates)) {
      return ocpiList.map((loc, idx) => {
        const lat = Number(loc.coordinates?.latitude ?? loc.lat);
        const lng = Number(loc.coordinates?.longitude ?? loc.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

        const operator = loc.operator?.name || loc.suboperator?.name || loc.owner?.name || 'Operador OCPI';
        const connectors = [];
        let cid = 1;
        let hasLiveStatus = false;

        (loc.evses || []).forEach(evse => {
          const mappedStatus = mapDynamicStatus(evse.status);
          if (['Libre', 'Ocupado', 'Reservado', 'Averiado'].includes(mappedStatus)) hasLiveStatus = true;
          (evse.connectors || []).forEach(c => {
            let kw = Number(c.max_electric_power);
            if (!kw && c.max_voltage && c.max_amperage) kw = (c.max_voltage * c.max_amperage) / 1000;
            if (kw > 1000) kw = kw / 1000;
            connectors.push({
              id: cid++,
              refId: evse.evse_id || evse.uid || String(cid),
              type: mapConnectorStandard(c.standard),
              maxPowerKw: Math.round((kw || 22) * 10) / 10,
              status: mappedStatus
            });
          });
        });

        if (connectors.length === 0) {
          connectors.push({ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });
        }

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
          pricePerKwh: maxKw >= 150 ? 0.52 : (maxKw >= 50 ? 0.45 : 0.36),
          priceEstimated: true,
          tariffNote: 'Estándar AFIR / OCPI',
          idleFee: loc.time_zone || 'Acceso público',
          amenities: Array.isArray(loc.facilities) && loc.facilities.length ? loc.facilities.slice(0, 4) : ['Feed Oficial AFIR/OCPI'],
          connectors,
          isCensus: !hasLiveStatus,
          isOfficial: true,
          sourceName: hasLiveStatus ? 'AFIR / OCPI en vivo' : 'REVE / NAP',
          sources: ['REVE / NAP'],
          lastUpdated: loc.last_updated || nowIso
        };
      }).filter(Boolean);
    }

    // 3. DATEX II JSON (energyInfrastructureTablePublication / energyInfrastructureSite)
    const sites = data?.energyInfrastructureTablePublication?.energyInfrastructureTable?.[0]?.energyInfrastructureSite
      || data?.energyInfrastructureTable?.[0]?.energyInfrastructureSite
      || data?.energyInfrastructureSite
      || null;
    if (Array.isArray(sites)) {
      return sites.map((site, idx) => {
        const lat = Number(site.entrance?.pointByCoordinates?.pointCoordinates?.latitude ?? site.lat);
        const lng = Number(site.entrance?.pointByCoordinates?.pointCoordinates?.longitude ?? site.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

        const siteId = site.id || `datex-json-${idx}`;
        const name = site.name?.values?.[0]?.value || site.name || `Estación REVE ${siteId}`;
        const operator = site.operator?.name?.values?.[0]?.value || site.operator?.name || 'Operador REVE';
        const connectors = [];
        let cid = 1;

        const stList = Array.isArray(site.energyInfrastructureStation) ? site.energyInfrastructureStation : [];
        stList.forEach(st => {
          (st.refillPoint || []).forEach(rp => {
            (rp.connector || [rp]).forEach(c => {
              let kw = Number(c.maxPowerAtSocket || c.maximumPower || 22);
              if (kw > 1000) kw = kw / 1000;
              connectors.push({
                id: cid++,
                refId: rp.id || String(cid),
                type: mapConnectorStandard(c.connectorType),
                maxPowerKw: Math.round(kw * 10) / 10,
                status: 'Operativo'
              });
            });
          });
        });

        if (connectors.length === 0) {
          connectors.push({ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' });
        }
        const maxKw = connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);

        return {
          id: `reve-${siteId}`,
          officialId: String(siteId),
          name,
          operator,
          address: site.address || `Coord. ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          city: site.city || fallbackCity || 'España',
          lat,
          lng,
          pricePerKwh: maxKw >= 150 ? 0.52 : (maxKw >= 50 ? 0.45 : 0.36),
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

    // 4. Array JSON plano estándar de CargaMapa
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
        tariffNote: s.tariffNote || 'Feed oficial REVE / NAP',
        idleFee: s.idleFee || 'Acceso público',
        amenities: Array.isArray(s.amenities) ? s.amenities : ['Feed Oficial'],
        connectors: Array.isArray(s.connectors) && s.connectors.length ? s.connectors : [{ id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Operativo' }],
        isCensus: Boolean(s.isCensus ?? true),
        isOfficial: true,
        sourceName: 'REVE / NAP',
        sources: ['REVE / NAP'],
        lastUpdated: s.lastUpdated || nowIso
      })).filter(s => !Number.isNaN(s.lat) && !Number.isNaN(s.lng));
    }

    throw new Error('Formato de feed oficial no reconocido (admite DATEX II XML/JSON, OCPI 2.2 y GeoJSON).');
  }

  function parseOfficialPayload(rawText, fallbackCity) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('<')) {
      return parseDatex2XmlStatic(trimmed, fallbackCity);
    }
    const json = JSON.parse(trimmed);
    return parseJsonOfficialFeed(json, fallbackCity);
  }

  /**
   * Fusiona y deduplica estaciones estáticas priorizando:
   * 1) REVE / NAP oficial -> 2) OpenStreetMap -> 3) Open Charge Map
   */
  function mergeAndDeduplicateStations(reveStations = [], osmStations = [], ocmStations = []) {
    const merged = [];
    const { haversineKm } = CM.utils;

    function addOrMerge(candidate, sourceTag) {
      const candSources = Array.isArray(candidate.sources) ? [...candidate.sources] : [sourceTag];
      const match = merged.find(existing => {
        const distMeters = haversineKm(existing.lat, existing.lng, candidate.lat, candidate.lng) * 1000;
        if (distMeters <= 28) return true;
        if (distMeters <= 55 && existing.operator.toLowerCase() === candidate.operator.toLowerCase()) return true;
        return false;
      });

      if (!match) {
        merged.push({
          ...candidate,
          sources: [...new Set(candSources)]
        });
        return;
      }

      // Enriquecer la estación existente sin pisar datos de mayor prioridad
      const combinedSources = [...new Set([...(match.sources || [match.sourceName]), ...candSources])];
      match.sources = combinedSources;
      match.sourceName = combinedSources.join(' + ');

      if (!match.address || match.address.startsWith('Coord.')) {
        if (candidate.address && !candidate.address.startsWith('Coord.')) match.address = candidate.address;
      }
      if (match.priceEstimated && !candidate.priceEstimated) {
        match.pricePerKwh = candidate.pricePerKwh;
        match.priceEstimated = false;
        match.tariffNote = candidate.tariffNote;
      }
      if ((!match.connectors || match.connectors.length <= 1) && candidate.connectors?.length > (match.connectors?.length || 0)) {
        match.connectors = candidate.connectors;
      }
      if (!match.sourceUrl && candidate.sourceUrl) {
        match.sourceUrl = candidate.sourceUrl;
      }
      if (Array.isArray(candidate.amenities) && candidate.amenities.length > 0) {
        match.amenities = [...new Set([...(match.amenities || []), ...candidate.amenities])].slice(0, 6);
      }
    }

    reveStations.forEach(s => addOrMerge(s, 'REVE / NAP'));
    osmStations.forEach(s => addOrMerge(s, 'OpenStreetMap'));
    ocmStations.forEach(s => addOrMerge(s, 'Open Charge Map'));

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
