# CargaMapa · Puntos de Recarga EV

Aplicación web modular con estética **Glassmorphism azul profundo** y arquitectura **híbrida sin costes** para datos de puntos de recarga:

1. **Capa estática (0 € · Fusión automática y deduplicación)**:
   - **Feeds oficiales REVE / NAP (España · AFIR)**: Compatible con **DATEX II v3** (XML y JSON), **OCPI 2.2** y **GeoJSON**, tanto por URL como importando un fichero descargado del Punto de Acceso Nacional (`nap.transportes.gob.es`) o `datos.gob.es`.
   - **OpenStreetMap (Overpass API)**: Activo siempre sin registro ni claves con varios servidores espejo y caché por zona.
   - **Open Charge Map (opcional en la fusión)**: Complementa tarifas comunitarias y conectores.
2. **Capa dinámica en vivo bajo demanda (0 € · Sin malgastar cuota)**:
   - **Endpoints dinámicos AFIR** (`EnergyInfrastructureStatusPublication` DATEX II / OCPI Status).
   - **TomTom EV Charging Stations Availability API** (capa gratuita de 2.500 peticiones/día): se consulta **solo al pulsar «Ver en vivo»** en la ficha de una estación, con caché de 90 segundos.
3. **Cartografía pública sin API Key**:
   - **Esri** (Callejero / Dark Gray Canvas en tono azul profundo), **IGN España**, **OpenStreetMap** y **Satélite**.

## Estructura del proyecto

```text
Mapa Cargadores/
├── index.html                        # Interfaz flotante Glassmorphism
├── README.md                         # Documentación y arquitectura
├── css/
│   └── styles.css                    # Sistema visual frosted-glass y estilos Leaflet
├── server/
│   └── proxy.mjs                     # Servidor estático + proxy CORS sin dependencias (Node.js)
└── js/
    ├── tailwind-config.js            # Paleta azul profundo y sombras glass
    ├── config.js                     # Ciudades, operadores, espejos Overpass y claves de almacenamiento
    ├── state.js                      # Estado centralizado (capa estática + en vivo)
    ├── utils.js                      # Haversine, BBox, cálculo de estado y debounce
    ├── app.js                        # Arranque, eventos y gestión del modal híbrido
    ├── data/
    │   └── demo-stations.js          # Respaldo local sin conexión
    ├── map/
    │   └── map-controller.js         # Leaflet, mapas públicos, marcadores de cristal y GPS
    ├── services/
    │   ├── reve-nap-parser.js        # Parser DATEX II v3 (XML/JSON), OCPI, GeoJSON y deduplicador
    │   ├── live-availability.js      # Consultas bajo demanda en vivo (AFIR dinámico + TomTom)
    │   └── stations-api.js           # Orquestador híbrido (REVE/NAP + OSM + OCM + Nominatim)
    └── ui/
        └── ui-controller.js          # Tarjetas, filtros, ficha con botón «Ver en vivo» y toasts
```

## Cómo ejecutarlo

### Opción 1 · Recomendada (con proxy CORS para REVE / NAP y TomTom en vivo)
```bash
node server/proxy.mjs
```
Abre `http://localhost:8080`. El frontend detecta automáticamente `/api/health` y enruta las llamadas a feeds REVE/NAP, AFIR y TomTom a través de `/api/proxy` sin errores CORS y con caché en memoria.

### Opción 2 · Directa sin servidor
Haz doble clic en `index.html`: funciona de inmediato con **OpenStreetMap**, **Open Charge Map**, mapas públicos sin clave e importación de ficheros locales `.xml` / `.json` / `.geojson` del NAP/REVE.
