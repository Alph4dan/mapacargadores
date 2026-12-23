# CargaMapa · Puntos de Recarga EV

Aplicación web modular para consultar puntos públicos de recarga de vehículo eléctrico en tiempo real usando fuentes abiertas (**OpenStreetMap / Overpass API**, **Open Charge Map** y cartografía pública **Esri / IGN España / OSM**).

## Estructura del proyecto

```text
Mapa Cargadores/
├── index.html                  # Documento HTML semántico y ligero
├── README.md                   # Documentación del proyecto
├── css/
│   └── styles.css              # Estilos personalizados, marcadores Leaflet y modo oscuro
└── js/
    ├── tailwind-config.js      # Configuración de paleta y tipografía de Tailwind
    ├── config.js               # Ciudades, colores por operador y servidores Overpass
    ├── state.js                # Estado centralizado y persistencia en localStorage
    ├── utils.js                # Funciones auxiliares (Haversine, BBox, formato, debounce)
    ├── app.js                  # Punto de entrada, eventos del DOM y arranque
    ├── data/
    │   └── demo-stations.js    # Dataset de respaldo sin conexión
    ├── map/
    │   └── map-controller.js   # Gestión de Leaflet, capas base públicas, marcadores y GPS
    ├── services/
    │   └── stations-api.js     # Clientes de APIs públicas (Overpass, Open Charge Map, Nominatim)
    └── ui/
        └── ui-controller.js    # Renderizado de tarjetas, filtros, ficha de estación y toasts
```

## Cómo abrirlo

La arquitectura usa carga paralela con `defer` bajo el espacio de nombres `window.CargaMapa`, por lo que funciona **sin paso de compilación** tanto:

1. **Directamente con doble clic** sobre `index.html` (`file://`).
2. **Con un servidor local** (recomendado para desarrollo o geolocalización GPS):
   ```bash
   python3 -m http.server 8080
   ```
   Y abriendo `http://localhost:8080` en el navegador.
