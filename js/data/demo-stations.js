/**
 * CargaMapa · Dataset compacto de respaldo sin conexión (centro y extraradio)
 */
(function (CM) {
  'use strict';

  // Formato tabular compacto: [id, nombre, operador, dirección, ciudad, lat, lng, €/kWh, [[tipo, kW, estado]]]
  const ROWS = [
    ['mad-01', 'Hub Castellana 120', 'Iberdrola', 'P.º Castellana 120', 'Madrid', 40.4498, -3.6908, 0.45, [['CCS2', 150, 'Libre'], ['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Ocupado']]],
    ['mad-02', 'Supercharger Alcobendas', 'Tesla Supercharger', 'Av. Bruselas 21', 'Alcobendas', 40.5356, -3.6419, 0.39, [['CCS2', 250, 'Libre'], ['CCS2', 250, 'Libre'], ['CCS2', 250, 'Ocupado']]],
    ['mad-03', 'Ionity Las Rozas A-6', 'Ionity', 'Ctra. A-6 km 19', 'Las Rozas', 40.4918, -3.8732, 0.65, [['CCS2', 350, 'Libre'], ['CCS2', 350, 'Libre']]],
    ['mad-04', 'Zunder Getafe Nassica', 'Zunder', 'Av. Río Guadalquivir 13', 'Getafe', 40.2709, -3.6968, 0.49, [['CCS2', 350, 'Libre'], ['CCS2', 150, 'Ocupado']]],
    ['mad-05', 'Repsol Rivas A-3', 'Repsol Waylet', 'Av. Técnica 4', 'Rivas-Vaciamadrid', 40.3392, -3.5246, 0.49, [['CCS2', 150, 'Libre'], ['CHAdeMO', 50, 'Libre']]],
    ['mad-06', 'Endesa X Pozuelo', 'Endesa X Way', 'Av. Europa 18', 'Pozuelo de Alarcón', 40.4384, -3.7928, 0.39, [['CCS2', 60, 'Libre'], ['Tipo 2', 22, 'Libre']]],
    ['bcn-01', 'Diagonal Mar Hub', 'Iberdrola', 'Av. Diagonal 3', 'Barcelona', 41.4096, 2.2165, 0.44, [['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Ocupado']]],
    ['bcn-02', 'Supercharger Sant Cugat', 'Tesla Supercharger', 'Av. Via Augusta 15', 'Sant Cugat', 41.4831, 2.0548, 0.38, [['CCS2', 250, 'Libre'], ['CCS2', 250, 'Libre']]],
    ['bcn-03', 'Zunder L\'Hospitalet', 'Zunder', 'Av. Granvia 75', 'L\'Hospitalet', 41.3586, 2.1292, 0.49, [['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Libre']]],
    ['vlc-01', 'Hub Ciudad de las Artes', 'Iberdrola', 'Av. López Piñero 14', 'Valencia', 39.4561, -0.3545, 0.43, [['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Libre']]],
    ['vlc-02', 'Zunder Paterna V-30', 'Zunder', 'Parque Táctica', 'Paterna', 39.5122, -0.4418, 0.52, [['CCS2', 300, 'Libre'], ['CCS2', 150, 'Libre']]],
    ['svq-01', 'Nervión Plaza Hub', 'Iberdrola', 'Av. Luis de Morales 3', 'Sevilla', 37.3865, -5.9722, 0.42, [['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Ocupado']]],
    ['svq-02', 'Supercharger Dos Hermanas', 'Tesla Supercharger', 'N-IV km 555', 'Dos Hermanas', 37.2914, -5.9321, 0.39, [['CCS2', 250, 'Libre'], ['CCS2', 250, 'Libre']]],
    ['sal-01', 'Estación Plaza de España', 'Iberdrola', 'Pl. España 12', 'Salamanca', 40.9708, -5.6612, 0.39, [['CCS2', 150, 'Libre'], ['Tipo 2', 22, 'Libre']]]
  ];

  function buildSimulatedStations() {
    const now = new Date().toISOString();
    return ROWS.map(([id, name, operator, address, city, lat, lng, pricePerKwh, conns]) => ({
      id,
      name,
      operator,
      address,
      city,
      lat,
      lng,
      pricePerKwh,
      tariffNote: 'Modo sin conexión',
      idleFee: 'Acceso público',
      amenities: ['24h', 'Parking'],
      connectors: conns.map(([type, maxPowerKw, status], i) => ({ id: i + 1, type, maxPowerKw, status })),
      isCensus: false,
      sourceName: 'Demo local',
      lastUpdated: now
    }));
  }

  CM.demo = { buildSimulatedStations };
})(window.CargaMapa = window.CargaMapa || {});
