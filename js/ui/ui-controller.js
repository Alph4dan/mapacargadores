/**
 * CargaMapa · Controlador de Interfaz Ligero (Paginación incremental + SVGs inline rápidos + Bottom-sheet móvil)
 */
(function (CM) {
  'use strict';

  // Iconos SVG inline ligeros para tarjetas (evita ejecutar lucide.createIcons sobre cientos de nodos)
  const ICON_PIN = '<svg class="w-3 h-3 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
  const ICON_ZAP = '<svg class="w-3 h-3 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
  const iconStar = filled => `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  const ICON_CLOSE = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const dot = { info: 'bg-sky-400', success: 'bg-teal-400', warning: 'bg-amber-400', error: 'bg-rose-400' }[type] || 'bg-sky-400';
    const el = document.createElement('div');
    el.className = 'pointer-events-auto glass-elevated px-3.5 py-2 rounded-2xl text-xs font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2 transition-all duration-200 translate-y-1 opacity-0 max-w-full';
    el.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${dot}"></span><span class="truncate">${CM.utils.escapeHtml(message)}</span>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.remove('translate-y-1', 'opacity-0'));
    setTimeout(() => {
      el.classList.add('opacity-0');
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function setLoadingState(loading, text = 'Cargando...') {
    CM.state.isLoading = loading;
    const badge = document.getElementById('mapLoadingBadge');
    const label = document.getElementById('mapLoadingText');
    const refreshIcon = document.getElementById('refreshIcon');
    if (label) label.textContent = text;
    badge?.classList.toggle('hidden', !loading);
    refreshIcon?.classList.toggle('animate-spin', loading);
    if (loading) document.getElementById('searchAreaBtn')?.classList.add('hidden');
  }

  function refreshIcons(rootEl) {
    if (typeof lucide !== 'undefined') {
      lucide.createIcons(rootEl ? { root: rootEl } : undefined);
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(CM.config.STORAGE_KEYS.THEME);
    document.documentElement.classList.toggle('dark', saved !== 'light');
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    CM.saveSetting(CM.config.STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    CM.map.updateMapTiles();
  }

  function updateModeBadge() {
    const state = CM.state;
    const badge = document.getElementById('dataModeBadge');
    if (!badge) return;

    if (state.isDemo || state.sourceMode === 'demo') {
      badge.className = 'hidden sm:inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25 w-fit mt-0.5';
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span><span id="dataModeBadgeText">Modo demo</span>';
      return;
    }

    const hasReve = Boolean(state.reveConfig.staticUrl || state.reveConfig.localStations.length);
    const hasLive = Boolean(state.liveConfig.tomtomApiKey || state.liveConfig.afirDynamicUrl);
    let label = 'OpenStreetMap';
    if (state.sourceMode === 'hybrid') {
      const parts = [];
      if (hasReve) parts.push('REVE');
      parts.push('OSM');
      if (state.includeOcmInHybrid && state.ocmApiKey) parts.push('OCM');
      if (hasLive) parts.push('Live');
      label = `Híbrido · ${parts.join('+')}`;
    } else if (state.sourceMode === 'ocm') label = 'Open Charge Map';
    else if (state.sourceMode === 'custom') label = 'Feed propio';

    badge.className = 'hidden sm:inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-200 border border-sky-400/25 hover:bg-sky-500/20 transition w-fit mt-0.5';
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span><span id="dataModeBadgeText">${label}</span>`;
  }

  function renderCityPills() {
    const container = document.getElementById('cityPills');
    if (!container) return;
    container.innerHTML = CM.config.CITIES.map(c => {
      const active = CM.state.center.label === c.name;
      return `<button onclick="selectCity('${c.id}')" class="shrink-0 px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold transition ${
        active ? 'glass-btn-primary text-white' : 'glass-btn text-slate-700 dark:text-slate-300'
      }">${c.name}</button>`;
    }).join('');
  }

  function updateFilterChipsUI() {
    const f = CM.state.filters;
    document.querySelectorAll('.status-filter-btn').forEach(b => {
      b.className = `status-filter-btn flex-1 py-1 px-2 rounded-full text-[11px] font-semibold transition ${
        b.dataset.status === f.status ? 'glass-btn-primary text-white' : 'text-slate-600 dark:text-slate-400'
      }`;
    });
    document.querySelectorAll('.conn-filter-btn').forEach(b => {
      b.className = `conn-filter-btn px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
        b.dataset.connector === f.connector ? 'glass-btn-primary text-white' : 'glass-btn text-slate-700 dark:text-slate-300'
      }`;
    });
    document.querySelectorAll('.power-filter-btn').forEach(b => {
      b.className = `power-filter-btn flex-1 py-1 px-2 rounded-full text-[11px] font-semibold transition ${
        Number(b.dataset.power) === f.minPower ? 'glass-btn-primary text-white' : 'glass-btn text-slate-700 dark:text-slate-300'
      }`;
    });

    const count = (f.status !== 'all') + (f.connector !== 'all') + (f.minPower > 0) + (f.maxPrice < 0.999) + f.favoritesOnly;
    const badge = document.getElementById('activeFilterCount');
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle('hidden', count === 0);
    }
    document.getElementById('favOnlyBtn')?.classList.toggle('text-amber-400', f.favoritesOnly);
  }

  function updateMobileFabLabel() {
    const text = document.getElementById('mobileViewText');
    if (!text) return;
    const n = CM.state.filtered.length;
    text.textContent = CM.state.mobileView === 'map' ? `Ver lista (${n})` : 'Ver mapa';
  }

  function renderSummary() {
    const state = CM.state;
    const list = state.filtered;
    document.getElementById('summaryCount').textContent = list.length;
    if (!list.length) {
      document.getElementById('summaryCheapest').textContent = '—';
      document.getElementById('summaryAvailable').textContent = '0';
    } else {
      let cheapest = Infinity, totalAvail = 0;
      for (let i = 0; i < list.length; i++) {
        if (list[i].pricePerKwh < cheapest) cheapest = list[i].pricePerKwh;
        totalAvail += list[i].meta.free;
      }
      document.getElementById('summaryCheapest').textContent = cheapest === 0 ? 'Gratis' : `${cheapest.toFixed(2)}€`;
      document.getElementById('summaryAvailable').textContent = totalAvail;
    }
    document.getElementById('lastUpdatedLabel').textContent = state.isLoading
      ? 'Actualizando...'
      : `Actualizado: ${CM.utils.formatTime(state.stations[0]?.lastUpdated)}`;
    updateMobileFabLabel();
  }

  function renderStationList() {
    const state = CM.state;
    const { escapeHtml, formatPrice } = CM.utils;
    const { OPERATOR_COLORS } = CM.config;
    const container = document.getElementById('stationList');
    if (!container) return;

    if (state.isLoading && !state.stations.length) {
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-14 px-5">
          <div class="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400 mb-3 animate-pulse">⚡</div>
          <h3 class="font-semibold text-sm text-slate-800 dark:text-slate-100">Cargando estaciones...</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${escapeHtml(state.center.label)} y extraradio</p>
        </div>`;
      return;
    }

    if (!state.filtered.length) {
      const q = state.filters.search.trim();
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-12 px-5">
          <h3 class="font-semibold text-sm text-slate-800 dark:text-slate-100">Sin resultados aquí</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${q ? `¿Ir a "${escapeHtml(q)}" en el mapa?` : 'Mueve el mapa o limpia los filtros.'}</p>
          <div class="flex flex-wrap items-center justify-center gap-2 mt-4">
            ${q ? `<button onclick="geocodeCurrentSearch()" class="glass-btn-primary px-4 py-1.5 rounded-full text-white text-xs font-semibold">Ir a "${escapeHtml(q)}"</button>` : ''}
            <button onclick="resetFilters()" class="glass-btn px-4 py-1.5 rounded-full text-slate-800 dark:text-slate-200 text-xs font-semibold">Limpiar</button>
          </div>
        </div>`;
      return;
    }

    const slice = state.filtered.slice(0, state.listLimit);
    const remaining = state.filtered.length - slice.length;

    const cardsHtml = slice.map(s => {
      const isSel = state.selectedId === s.id;
      const isFav = state.favorites.includes(s.id);
      const opClass = OPERATOR_COLORS[s.operator] || 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/20';
      const connTypes = [...new Set(s.connectors.map(c => c.type))].join(' · ');
      const isFree = Number(s.pricePerKwh) === 0;

      return `
        <article onclick="selectStation('${escapeHtml(s.id)}', true)"
          class="cursor-pointer rounded-2xl p-3 glass-card ${isSel ? 'glass-card-active' : ''}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${opClass}">${escapeHtml(s.operator)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.meta.badgeClass}">${escapeHtml(s.meta.badgeText)}</span>
              </div>
              <h3 class="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">${escapeHtml(s.name)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${escapeHtml(s.address)} · ${escapeHtml(s.city)}</p>
            </div>
            <button onclick="event.stopPropagation(); toggleFavorite('${escapeHtml(s.id)}')" title="Favorito"
              class="p-1.5 rounded-full hover:bg-white/10 shrink-0 ${isFav ? 'text-amber-400' : 'text-slate-400/60 dark:text-slate-500'}">
              ${iconStar(isFav)}
            </button>
          </div>
          <div class="flex items-end justify-between mt-2.5 pt-2 border-t border-slate-200/45 dark:border-sky-200/10">
            <div class="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 min-w-0">
              <span class="inline-flex items-center gap-1 font-medium shrink-0">${ICON_PIN}${s.meta.distanceKm.toFixed(1)} km</span>
              <span class="inline-flex items-center gap-1 font-medium shrink-0">${ICON_ZAP}${s.meta.maxPowerKw} kW</span>
              <span class="text-[11px] text-slate-400 truncate">${escapeHtml(connTypes)}</span>
            </div>
            <div class="text-right leading-none shrink-0 pl-2">
              <span class="text-sm font-bold ${isFree ? 'text-teal-500 dark:text-teal-300' : 'text-slate-900 dark:text-white'}">${formatPrice(s.pricePerKwh, s.priceEstimated)}</span>
              ${isFree ? '' : '<span class="text-[10px] text-slate-400">/kWh</span>'}
            </div>
          </div>
        </article>`;
    }).join('');

    const moreBtnHtml = remaining > 0
      ? `<button onclick="loadMoreStations()" class="w-full py-2.5 rounded-2xl glass-btn text-xs font-semibold text-sky-700 dark:text-sky-200">Mostrar más (${remaining} restantes)</button>`
      : '';

    container.innerHTML = cardsHtml + moreBtnHtml;
  }

  function renderDetailPanel(s) {
    const state = CM.state;
    const { escapeHtml, formatPrice, formatTime } = CM.utils;
    const panel = document.getElementById('detailPanel');
    if (!panel) return;

    const isFav = state.favorites.includes(s.id);
    const opClass = CM.config.OPERATOR_COLORS[s.operator] || 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/20';
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
    const isFree = Number(s.pricePerKwh) === 0;
    const isChecking = state.liveCheckingId === s.id;
    const hasLive = Boolean((state.liveConfig.tomtomApiKey || '').trim() || (state.liveConfig.afirDynamicUrl || '').trim());

    const connectorsHtml = s.connectors.map(c => {
      const badge = (c.status === 'Libre' || c.status === 'Operativo')
        ? 'bg-teal-500/15 text-teal-700 dark:text-teal-200 border border-teal-400/25'
        : c.status === 'Ocupado'
          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200 border border-rose-400/25'
          : (c.status === 'Reservado' || c.status === 'Solo clientes')
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25'
            : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/25';
      return `
        <div class="flex items-center justify-between px-3 py-2 rounded-2xl bg-white/50 dark:bg-abyss-950/45 border border-slate-200/50 dark:border-sky-200/10">
          <div class="flex items-center gap-2.5">
            <span class="w-6 h-6 rounded-full bg-sky-500/12 border border-sky-400/20 text-sky-700 dark:text-sky-200 text-[10px] font-semibold flex items-center justify-center">#${c.id}</span>
            <div>
              <div class="text-xs font-semibold text-slate-900 dark:text-white">${escapeHtml(c.type)}</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400">${c.maxPowerKw} kW</div>
            </div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${badge}">${escapeHtml(c.status)}</span>
        </div>`;
    }).join('');

    const amenitiesHtml = (s.amenities || []).map(a =>
      `<span class="px-2.5 py-0.5 rounded-full bg-white/50 dark:bg-abyss-950/45 border border-slate-200/50 dark:border-sky-200/10 text-[11px] text-slate-600 dark:text-slate-300">${escapeHtml(a)}</span>`
    ).join('');

    panel.innerHTML = `
      <div class="sm:hidden flex justify-center pt-2 pb-0.5" onclick="closeDetailPanel()">
        <span class="w-10 h-1 rounded-full bg-slate-400/40"></span>
      </div>
      <div class="px-4 py-3 border-b border-slate-200/50 dark:border-sky-200/10 flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap mb-1">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${opClass}">${escapeHtml(s.operator)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.meta.badgeClass}">${escapeHtml(s.meta.badgeText)}</span>
            ${s.liveProvider ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/20 text-teal-700 dark:text-teal-200 border border-teal-400/35">En vivo · ${escapeHtml(s.liveProvider)}</span>` : ''}
          </div>
          <h3 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">${escapeHtml(s.name)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">${escapeHtml(s.address)}, ${escapeHtml(s.city)} · ${s.meta.distanceKm.toFixed(1)} km</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button onclick="toggleFavorite('${escapeHtml(s.id)}')" class="p-2 rounded-full hover:bg-white/10 ${isFav ? 'text-amber-400' : 'text-slate-400'}">${iconStar(isFav)}</button>
          <button onclick="closeDetailPanel()" class="p-2 rounded-full hover:bg-white/10 text-slate-400">${ICON_CLOSE}</button>
        </div>
      </div>

      <div class="p-3.5 sm:p-4 overflow-y-auto custom-scroll space-y-3.5">
        <div class="p-3 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[10px] font-semibold text-sky-700 dark:text-sky-300 uppercase tracking-widest">${state.isDemo ? 'Tarifa demo' : (s.priceEstimated ? 'Tarifa orientativa' : 'Tarifa pública')}</div>
            <div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">${escapeHtml(s.tariffNote || 'Según operador')}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-base sm:text-lg font-bold text-slate-900 dark:text-sky-200">${formatPrice(s.pricePerKwh, s.priceEstimated)}</div>
            ${isFree ? '' : '<div class="text-[10px] text-sky-600 dark:text-sky-300/80">/kWh</div>'}
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <h4 class="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Conectores (${s.connectors.length})</h4>
            <button onclick="checkLiveAvailability('${escapeHtml(s.id)}')" ${isChecking ? 'disabled' : ''}
              class="glass-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold text-sky-700 dark:text-sky-200 disabled:opacity-60">
              <span class="w-2 h-2 rounded-full ${isChecking ? 'bg-sky-400 animate-ping' : 'bg-teal-400'}"></span>
              <span>${isChecking ? 'Consultando...' : (hasLive ? 'Ver en vivo' : 'Activar en vivo')}</span>
            </button>
          </div>
          <div class="space-y-1.5 max-h-40 overflow-y-auto custom-scroll pr-0.5">${connectorsHtml}</div>
        </div>

        ${amenitiesHtml ? `<div class="flex flex-wrap gap-1.5">${amenitiesHtml}</div>` : ''}

        <div class="text-[11px] text-slate-400 flex items-center justify-between">
          <span>${formatTime(s.lastUpdated)}</span>
          ${s.sourceUrl
            ? `<a href="${escapeHtml(s.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="text-sky-600 dark:text-sky-300 font-medium hover:underline">${escapeHtml(s.sourceName || 'Fuente')} ↗</a>`
            : `<span>${escapeHtml(s.sourceName || 'Local')}</span>`}
        </div>
      </div>

      <div class="px-4 pt-2.5 pb-1 border-t border-slate-200/50 dark:border-sky-200/10">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer"
          class="glass-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-white text-xs font-semibold">
          Abrir ruta en Google Maps
        </a>
      </div>`;

    panel.classList.remove('hidden');
    // En móvil ocultamos el botón flotante Lista/Mapa mientras la hoja de detalle está abierta para que no se solapen
    if (window.innerWidth < 1024) {
      document.getElementById('mobileViewToggle')?.classList.add('hidden');
    }
  }

  function applyFiltersAndRender(resetPage = true) {
    const state = CM.state;
    if (resetPage) state.listLimit = CM.config.LIST_PAGE_SIZE;
    const f = state.filters;
    const q = f.search.trim().toLowerCase();

    const out = [];
    for (let i = 0; i < state.stations.length; i++) {
      const raw = state.stations[i];
      if (f.favoritesOnly && !state.favorites.includes(raw.id)) continue;
      if (f.connector !== 'all' && !raw.connectors.some(c => c.type === f.connector)) continue;
      if (f.maxPrice < 0.999 && Number(raw.pricePerKwh) > f.maxPrice + 0.0001) continue;
      if (q && !`${raw.name} ${raw.operator} ${raw.address} ${raw.city}`.toLowerCase().includes(q)) continue;

      const meta = CM.utils.computeStationMeta(raw);
      if (f.status === 'available' && meta.free === 0) continue;
      if (f.minPower > 0 && meta.maxPowerKw < f.minPower) continue;

      out.push({ ...raw, meta });
    }

    out.sort((a, b) => {
      if (f.sort === 'price') return a.pricePerKwh - b.pricePerKwh || a.meta.distanceKm - b.meta.distanceKm;
      if (f.sort === 'power') return b.meta.maxPowerKw - a.meta.maxPowerKw || a.meta.distanceKm - b.meta.distanceKm;
      return a.meta.distanceKm - b.meta.distanceKm;
    });

    state.filtered = out;
    updateFilterChipsUI();
    renderSummary();
    renderStationList();
    CM.map.renderMarkers();
  }

  function selectStation(id, fromList = false) {
    const state = CM.state;
    state.selectedId = id;
    const station = state.filtered.find(s => s.id === id)
      || state.stations.map(x => ({ ...x, meta: CM.utils.computeStationMeta(x) })).find(x => x.id === id);
    if (!station) return;

    if (fromList && window.innerWidth < 1024) setMobileView('map');
    document.getElementById('filterBar')?.classList.add('hidden');

    CM.map.focusStation(station.lat, station.lng);
    renderStationList();
    CM.map.renderMarkers();
    renderDetailPanel(station);
  }

  function closeDetailPanel() {
    CM.state.selectedId = null;
    document.getElementById('detailPanel')?.classList.add('hidden');
    if (window.innerWidth < 1024) {
      document.getElementById('mobileViewToggle')?.classList.remove('hidden');
    }
    renderStationList();
    CM.map.renderMarkers();
  }

  function setMobileView(mode) {
    CM.state.mobileView = mode;
    const sidebar = document.getElementById('sidebarPanel');
    const overlays = document.getElementById('mapOverlays');
    const icon = document.getElementById('mobileViewIcon');

    if (window.innerWidth >= 1024) {
      sidebar?.classList.remove('hidden');
      sidebar?.classList.add('flex');
      overlays?.classList.remove('hidden');
      CM.map.invalidateSize(120);
      return;
    }

    if (mode === 'map') {
      sidebar?.classList.add('hidden');
      sidebar?.classList.remove('flex');
      overlays?.classList.remove('hidden');
      icon?.setAttribute('data-lucide', 'list');
      CM.map.invalidateSize(100);
    } else {
      closeDetailPanel();
      sidebar?.classList.remove('hidden');
      sidebar?.classList.add('flex');
      overlays?.classList.add('hidden');
      icon?.setAttribute('data-lucide', 'map');
    }
    updateMobileFabLabel();
    refreshIcons(document.getElementById('mobileViewToggle'));
  }

  function toggleMobileView() {
    setMobileView(CM.state.mobileView === 'list' ? 'map' : 'list');
  }

  function openApiModal() {
    const state = CM.state;
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setVal('reveStaticUrlInput', state.reveConfig.staticUrl);
    setVal('reveAuthHeaderInput', state.reveConfig.authHeader);
    setVal('reveAuthValueInput', state.reveConfig.authValue);
    setVal('tomtomApiKeyInput', state.liveConfig.tomtomApiKey);
    setVal('afirDynamicUrlInput', state.liveConfig.afirDynamicUrl);
    setVal('ocmApiKeyInput', state.ocmApiKey);

    const chk = document.getElementById('includeOcmCheckbox');
    if (chk) chk.checked = Boolean(state.includeOcmInHybrid);

    const localBadge = document.getElementById('reveLocalFileStatus');
    if (localBadge) {
      localBadge.textContent = state.reveConfig.localStations.length
        ? `Cargado: ${state.reveConfig.localFileName} (${state.reveConfig.localStations.length})`
        : 'Opcional: fichero .xml / .json / .geojson del NAP';
    }

    document.getElementById('apiModal')?.classList.remove('hidden');
  }

  function closeApiModal() {
    document.getElementById('apiModal')?.classList.add('hidden');
  }

  function clearSearchInputs() {
    CM.state.filters.search = '';
    const input = document.getElementById('searchInput');
    if (input) input.value = '';
    document.getElementById('clearSearchBtn')?.classList.add('hidden');
  }

  CM.ui = {
    showToast,
    setLoadingState,
    refreshIcons,
    initTheme,
    toggleTheme,
    updateModeBadge,
    renderCityPills,
    applyFiltersAndRender,
    renderStationList,
    renderDetailPanel,
    selectStation,
    closeDetailPanel,
    setMobileView,
    toggleMobileView,
    openApiModal,
    closeApiModal,
    clearSearchInputs
  };
})(window.CargaMapa = window.CargaMapa || {});
