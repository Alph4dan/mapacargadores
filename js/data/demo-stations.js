/**
 * CargaMapa · Dataset local de respaldo sin conexión (36 estaciones en España)
 */
(function (CM) {
  'use strict';

  function buildSimulatedStations() {
    const now = new Date().toISOString();
    const raw = [
      // --- MADRID (8) ---
      {
        id: 'mad-01', name: 'Hub Castellana 120', operator: 'Iberdrola',
        address: 'Paseo de la Castellana 120', city: 'Madrid', lat: 40.4498, lng: -3.6908,
        pricePerKwh: 0.45, tariffNote: 'Sin suscripción', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', '24h', 'Cafetería', 'Techo'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 50, status: 'Ocupado' },
          { id: 4, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },
      {
        id: 'mad-02', name: 'Estación Repsol Méndez Álvaro', operator: 'Repsol Waylet',
        address: 'Calle de Méndez Álvaro 52', city: 'Madrid', lat: 40.3976, lng: -3.6798,
        pricePerKwh: 0.49, tariffNote: 'Descuento con app Waylet', idleFee: '0,08 €/min tras 45 min',
        amenities: ['Cafetería', '24h', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 350, status: 'Ocupado' },
          { id: 3, type: 'CHAdeMO', maxPowerKw: 50, status: 'Libre' }
        ]
      },
      {
        id: 'mad-03', name: 'Supercharger Plaza Norte', operator: 'Tesla Supercharger',
        address: 'Av. de la Vega 15', city: 'Madrid', lat: 40.4368, lng: -3.7191,
        pricePerKwh: 0.39, tariffNote: 'Abierto a todos los EV', idleFee: '0,50 €/min al 100%',
        amenities: ['Parking', '24h', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 250, status: 'Ocupado' },
          { id: 4, type: 'CCS2', maxPowerKw: 250, status: 'Ocupado' }
        ]
      },
      {
        id: 'mad-04', name: 'Parking Serrano Plaza', operator: 'Endesa X Way',
        address: 'Calle de Serrano 72', city: 'Madrid', lat: 40.4316, lng: -3.6869,
        pricePerKwh: 0.35, tariffNote: 'Tarifa Pay per Use', idleFee: 'Gratis 2h',
        amenities: ['Parking', 'Techo', 'Aseos'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' },
          { id: 3, type: 'CCS2', maxPowerKw: 50, status: 'Ocupado' }
        ]
      },
      {
        id: 'mad-05', name: 'Zunder A-2 IFEMA', operator: 'Zunder',
        address: 'Av. del Partenón 5', city: 'Madrid', lat: 40.4654, lng: -3.6163,
        pricePerKwh: 0.55, tariffNote: 'Plug & Charge disponible', idleFee: '0,06 €/min tras 60 min',
        amenities: ['Parking', '24h', 'Techo'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Reservado' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },
      {
        id: 'mad-06', name: 'Ionity Las Rozas Hub', operator: 'Ionity',
        address: 'Ctra. A-6 km 18', city: 'Madrid', lat: 40.4105, lng: -3.7392,
        pricePerKwh: 0.65, tariffNote: '0,39€ con Passport', idleFee: 'Sin cargo extra',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 350, status: 'Libre' }
        ]
      },
      {
        id: 'mad-07', name: 'Acciona Atocha Estación', operator: 'Acciona Recarga',
        address: 'Plaza del Emperador Carlos V', city: 'Madrid', lat: 40.4071, lng: -3.6914,
        pricePerKwh: 0.31, tariffNote: 'Energía 100% renovable', idleFee: '0,04 €/min tras 90 min',
        amenities: ['Parking', 'Techo'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 11, status: 'Averiado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 11, status: 'Averiado' }
        ]
      },
      {
        id: 'mad-08', name: 'Wenea Goya Mercado', operator: 'Wenea',
        address: 'Calle de Alcalá 145', city: 'Madrid', lat: 40.4241, lng: -3.6754,
        pricePerKwh: 0.42, tariffNote: 'Sin suscripción', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 50, status: 'Libre' },
          { id: 2, type: 'CHAdeMO', maxPowerKw: 50, status: 'Ocupado' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },

      // --- BARCELONA (8) ---
      {
        id: 'bcn-01', name: 'Diagonal Mar EV Hub', operator: 'Iberdrola',
        address: 'Avinguda Diagonal 3', city: 'Barcelona', lat: 41.4096, lng: 2.2165,
        pricePerKwh: 0.44, tariffNote: 'Sin suscripción', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', 'Cafetería', 'Aseos', 'Techo'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'bcn-02', name: 'Supercharger Glòries', operator: 'Tesla Supercharger',
        address: 'Plaça de les Glòries Catalanes 18', city: 'Barcelona', lat: 41.4036, lng: 2.1874,
        pricePerKwh: 0.38, tariffNote: 'Tarifa valle 0,32€', idleFee: '0,50 €/min al 100%',
        amenities: ['Parking', '24h', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 250, status: 'Ocupado' },
          { id: 3, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 4, type: 'CCS2', maxPowerKw: 250, status: 'Ocupado' }
        ]
      },
      {
        id: 'bcn-03', name: 'Endesa X Eixample', operator: 'Endesa X Way',
        address: 'Carrer de Balmes 192', city: 'Barcelona', lat: 41.3965, lng: 2.1528,
        pricePerKwh: 0.36, tariffNote: 'Pago con tarjeta', idleFee: 'Sin cargo 1h',
        amenities: ['Parking', 'Techo'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 50, status: 'Ocupado' }
        ]
      },
      {
        id: 'bcn-04', name: 'Repsol Waylet Sants', operator: 'Repsol Waylet',
        address: 'Carrer de Tarragona 108', city: 'Barcelona', lat: 41.3792, lng: 2.1449,
        pricePerKwh: 0.52, tariffNote: 'Carga ultrarrápida', idleFee: '0,08 €/min tras 45 min',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Ocupado' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Ocupado' }
        ]
      },
      {
        id: 'bcn-05', name: 'Zunder Gran Via 2', operator: 'Zunder',
        address: 'Avinguda de la Granvia 75', city: 'Barcelona', lat: 41.3586, lng: 2.1292,
        pricePerKwh: 0.49, tariffNote: 'Autocharge compatible', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', 'Techo', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CHAdeMO', maxPowerKw: 50, status: 'Libre' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },
      {
        id: 'bcn-06', name: 'Ionity El Prat Access', operator: 'Ionity',
        address: 'C-31 km 192', city: 'Barcelona', lat: 41.3450, lng: 2.1050,
        pricePerKwh: 0.65, tariffNote: '0,39€ con suscripción', idleFee: 'Sin cargo extra',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 350, status: 'Libre' }
        ]
      },
      {
        id: 'bcn-07', name: 'Allego Poblenou Tech', operator: 'Allego',
        address: 'Carrer de Llull 112', city: 'Barcelona', lat: 41.3991, lng: 2.1965,
        pricePerKwh: 0.59, tariffNote: 'Contactless sin app', idleFee: '0,10 €/min tras 45 min',
        amenities: ['24h'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Averiado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Averiado' }
        ]
      },
      {
        id: 'bcn-08', name: 'Acciona Moll de la Fusta', operator: 'Acciona Recarga',
        address: 'Passeig de Colom 12', city: 'Barcelona', lat: 41.3788, lng: 2.1806,
        pricePerKwh: 0.29, tariffNote: 'Tarifa municipal promo', idleFee: 'Gratis 90 min',
        amenities: ['Parking', '24h'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },

      // --- SALAMANCA (7) ---
      {
        id: 'sal-01', name: 'Estación Plaza de España', operator: 'Iberdrola',
        address: 'Plaza de España 12', city: 'Salamanca', lat: 40.9708, lng: -5.6612,
        pricePerKwh: 0.39, tariffNote: 'Sin suscripción', idleFee: '0,04 €/min tras 60 min',
        amenities: ['Parking', '24h', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'sal-02', name: 'Repsol Waylet María Auxiliadora', operator: 'Repsol Waylet',
        address: 'Av. de María Auxiliadora 78', city: 'Salamanca', lat: 40.9762, lng: -5.6548,
        pricePerKwh: 0.45, tariffNote: 'Descuento Waylet', idleFee: '0,06 €/min tras 45 min',
        amenities: ['Cafetería', 'Aseos', '24h'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Ocupado' },
          { id: 2, type: 'CCS2', maxPowerKw: 50, status: 'Libre' },
          { id: 3, type: 'CHAdeMO', maxPowerKw: 50, status: 'Libre' }
        ]
      },
      {
        id: 'sal-03', name: 'Endesa X El Corte Inglés', operator: 'Endesa X Way',
        address: 'Calle de María Auxiliadora 71', city: 'Salamanca', lat: 40.9746, lng: -5.6565,
        pricePerKwh: 0.34, tariffNote: 'Tarifa estándar', idleFee: 'Gratis 2h',
        amenities: ['Parking', 'Techo', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 50, status: 'Ocupado' }
        ]
      },
      {
        id: 'sal-04', name: 'Zunder Ruta de la Plata A-66', operator: 'Zunder',
        address: 'Ctra. de Zamora km 335', city: 'Salamanca', lat: 40.9854, lng: -5.6761,
        pricePerKwh: 0.47, tariffNote: 'Plug & Charge', idleFee: '0,05 €/min tras 60 min',
        amenities: ['24h', 'Techo', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 150, status: 'Reservado' }
        ]
      },
      {
        id: 'sal-05', name: 'Wenea Hospital Universitario', operator: 'Wenea',
        address: 'Paseo de San Vicente 182', city: 'Salamanca', lat: 40.9631, lng: -5.6752,
        pricePerKwh: 0.38, tariffNote: 'Sin cuota mensual', idleFee: '0,04 €/min tras 90 min',
        amenities: ['Parking', '24h'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'sal-06', name: 'Acciona Campus Unamuno', operator: 'Acciona Recarga',
        address: 'Calle Donantes de Sangre s/n', city: 'Salamanca', lat: 40.9655, lng: -5.6708,
        pricePerKwh: 0.25, tariffNote: 'Tarifa reducida universitaria', idleFee: 'Sin cargo',
        amenities: ['Parking'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 11, status: 'Libre' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 11, status: 'Libre' }
        ]
      },
      {
        id: 'sal-07', name: 'Supercharger Salamanca Sur', operator: 'Tesla Supercharger',
        address: 'Av. de los Maristas 20', city: 'Salamanca', lat: 40.9589, lng: -5.6615,
        pricePerKwh: 0.39, tariffNote: 'Abierto a otros EV', idleFee: '0,50 €/min al 100%',
        amenities: ['Parking', '24h'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 250, status: 'Averiado' },
          { id: 2, type: 'CCS2', maxPowerKw: 250, status: 'Libre' }
        ]
      },

      // --- VALENCIA (6) ---
      {
        id: 'vlc-01', name: 'Hub Ciudad de las Artes', operator: 'Iberdrola',
        address: 'Av. del Professor López Piñero 14', city: 'Valencia', lat: 39.4561, lng: -0.3545,
        pricePerKwh: 0.43, tariffNote: 'Sin suscripción', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', 'Techo', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Ocupado' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },
      {
        id: 'vlc-02', name: 'Supercharger Campanar', operator: 'Tesla Supercharger',
        address: 'Av. de Pío XII 51', city: 'Valencia', lat: 39.4805, lng: -0.3958,
        pricePerKwh: 0.37, tariffNote: 'Tarifa valle 0,31€', idleFee: '0,50 €/min al 100%',
        amenities: ['Parking', '24h', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 250, status: 'Libre' }
        ]
      },
      {
        id: 'vlc-03', name: 'Repsol Waylet Puerto', operator: 'Repsol Waylet',
        address: 'Av. de les Balears 64', city: 'Valencia', lat: 39.4628, lng: -0.3422,
        pricePerKwh: 0.50, tariffNote: 'Pago con Waylet o tarjeta', idleFee: '0,07 €/min tras 45 min',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Ocupado' },
          { id: 2, type: 'CHAdeMO', maxPowerKw: 50, status: 'Libre' }
        ]
      },
      {
        id: 'vlc-04', name: 'Endesa X Colón Centro', operator: 'Endesa X Way',
        address: 'Carrer de Colón 42', city: 'Valencia', lat: 39.4682, lng: -0.3712,
        pricePerKwh: 0.35, tariffNote: 'Sin cuota mensual', idleFee: 'Gratis 2h',
        amenities: ['Parking', 'Techo'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'vlc-05', name: 'Zunder V-30 Quart', operator: 'Zunder',
        address: 'Autovía V-30 km 9', city: 'Valencia', lat: 39.4754, lng: -0.4150,
        pricePerKwh: 0.54, tariffNote: 'Plug & Charge', idleFee: '0,05 €/min tras 60 min',
        amenities: ['24h', 'Techo'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Libre' }
        ]
      },
      {
        id: 'vlc-06', name: 'Wenea Ruzafa Market', operator: 'Wenea',
        address: 'Carrer de Cuba 28', city: 'Valencia', lat: 39.4622, lng: -0.3749,
        pricePerKwh: 0.41, tariffNote: 'Energía verde certificada', idleFee: '0,04 €/min tras 60 min',
        amenities: ['Parking', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 50, status: 'Averiado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Averiado' }
        ]
      },

      // --- SEVILLA (7) ---
      {
        id: 'svq-01', name: 'Nervión Plaza Hub', operator: 'Iberdrola',
        address: 'Av. de Luis de Morales 3', city: 'Sevilla', lat: 37.3865, lng: -5.9722,
        pricePerKwh: 0.42, tariffNote: 'Sin suscripción', idleFee: '0,05 €/min tras 60 min',
        amenities: ['Parking', 'Techo', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'svq-02', name: 'Endesa X Cartuja Tech', operator: 'Endesa X Way',
        address: 'Av. de Américo Vespucio 5', city: 'Sevilla', lat: 37.4052, lng: -6.0061,
        pricePerKwh: 0.33, tariffNote: 'Tarifa Pay per Use', idleFee: 'Gratis 2h',
        amenities: ['Parking', '24h'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Libre' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 3, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' }
        ]
      },
      {
        id: 'svq-03', name: 'Repsol Waylet Santa Justa', operator: 'Repsol Waylet',
        address: 'Av. de Kansas City 32', city: 'Sevilla', lat: 37.3924, lng: -5.9756,
        pricePerKwh: 0.48, tariffNote: 'Descuento Waylet', idleFee: '0,08 €/min tras 45 min',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Ocupado' },
          { id: 2, type: 'CCS2', maxPowerKw: 150, status: 'Ocupado' },
          { id: 3, type: 'CHAdeMO', maxPowerKw: 50, status: 'Libre' }
        ]
      },
      {
        id: 'svq-04', name: 'Supercharger Lagoh', operator: 'Tesla Supercharger',
        address: 'Av. de Palmas Altas 1', city: 'Sevilla', lat: 37.3422, lng: -5.9896,
        pricePerKwh: 0.38, tariffNote: 'Abierto a todos los EV', idleFee: '0,50 €/min al 100%',
        amenities: ['Parking', 'Techo', 'Cafetería'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 250, status: 'Libre' },
          { id: 3, type: 'CCS2', maxPowerKw: 250, status: 'Ocupado' }
        ]
      },
      {
        id: 'svq-05', name: 'Zunder Triana Puente', operator: 'Zunder',
        address: 'Calle Pagés del Corro 98', city: 'Sevilla', lat: 37.3812, lng: -6.0042,
        pricePerKwh: 0.51, tariffNote: 'Autocharge compatible', idleFee: '0,06 €/min tras 60 min',
        amenities: ['Parking', '24h'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 150, status: 'Ocupado' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Ocupado' }
        ]
      },
      {
        id: 'svq-06', name: 'Ionity SE-30 Sur', operator: 'Ionity',
        address: 'SE-30 km 8', city: 'Sevilla', lat: 37.3720, lng: -5.9480,
        pricePerKwh: 0.65, tariffNote: '0,39€ con Passport', idleFee: 'Sin cargo extra',
        amenities: ['24h', 'Cafetería', 'Aseos'],
        connectors: [
          { id: 1, type: 'CCS2', maxPowerKw: 350, status: 'Libre' },
          { id: 2, type: 'CCS2', maxPowerKw: 350, status: 'Libre' }
        ]
      },
      {
        id: 'svq-07', name: 'Acciona Prado San Sebastián', operator: 'Acciona Recarga',
        address: 'Av. del Cid 1', city: 'Sevilla', lat: 37.3796, lng: -5.9866,
        pricePerKwh: 0.28, tariffNote: 'Energía 100% renovable', idleFee: 'Sin cargo 90 min',
        amenities: ['Parking'],
        connectors: [
          { id: 1, type: 'Tipo 2', maxPowerKw: 22, status: 'Libre' },
          { id: 2, type: 'Tipo 2', maxPowerKw: 22, status: 'Reservado' }
        ]
      }
    ];

    return raw.map(s => ({ ...s, isCensus: false, lastUpdated: now }));
  }

  CM.demo = {
    buildSimulatedStations
  };
})(window.CargaMapa = window.CargaMapa || {});
