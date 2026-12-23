/**
 * CargaMapa · Controlador de Interfaz (UI): tarjetas, filtros, detalle, modal y toasts
 */
(function (CM) {
  'use strict';

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    const dotColors = {
      info: 'bg-sky-400',
      success: 'bg-teal-400',
      warning: 'bg-amber-400',
      error: 'bg-rose-400'
    };
    const dot = dotColors[type] || dotColors.info;
    el.className = 'pointer-events-auto glass-elevated px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2.5 transition-all duration-300 translate-y-2 opacity-0';
    el.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${dot}"></span><span>${CM.utils.escapeHtml(message)}</span>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.remove('translate-y-2', 'opacity-0'));
    setTimeout(() => {
      el.classList.add('opacity-0', 'translate-y-1');
      setTimeout(() => el.remove(), 300);
    }, 3400);
  }

  function setLoadingState(loading, text = 'Consultando cargadores públicos...') {
    CM.state.isLoading = loading;
    const badge = document.getElementById('mapLoadingBadge');
    const label = document.getElementById('mapLoadingText');
    const refreshIcon = document.getElementById('refreshIcon');
    if (label) label.textContent = text;
    if (badge) badge.classList.toggle('hidden', !loading);
    if (refreshIcon) refreshIcon.classList.toggle('animate-spin', loading);
    if (loading) {
      document.getElementById('searchAreaBtn')?.classList.add('hidden');
    }
  }

  function refreshIcons() {
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(CM.config.STORAGE_KEYS.THEME);
    if (saved === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem(CM.config.STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    CM.map.updateMapTiles();
  }

  function updateModeBadge() {
    const state = CM.state;
    const badge = document.getElementById('dataModeBadge');
    if (!badge) return;

    if (state.isDemo || state.sourceMode === 'demo') {
      badge.className = 'inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-200 border border-amber-400/25 hover:bg-amber-500/25 transition w-fit mt-0.5';
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span><span id="dataModeBadgeText">Modo demo</span>';
    } else {
      const hasReve = Boolean(state.reveConfig.staticUrl || state.reveConfig.localStations.length > 0);
      const hasLive = Boolean(state.liveConfig.tomtomApiKey || state.liveConfig.afirDynamicUrl);
      let label = 'Híbrido · OSM';
      if (state.sourceMode === 'hybrid') {
        const parts = [];
        if (hasReve) parts.push('REVE/NAP');
        parts.push('OSM');
        if (state.includeOcmInHybrid && state.ocmApiKey) parts.push('OCM');
        if (hasLive) parts.push('En vivo');
        label = `Híbrido · ${parts.join(' + ')}`;
      } else if (state.sourceMode === 'ocm') {
        label = 'Open Charge Map';
      } else if (state.sourceMode === 'osm') {
        label = 'OpenStreetMap';
      } else if (state.sourceMode === 'custom') {
        label = 'Feed propio';
      }

      badge.className = 'inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-200 border border-sky-400/25 hover:bg-sky-500/20 transition w-fit mt-0.5';
      badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span><span id="dataModeBadgeText">${label}</span>`;
    }
  }

  function renderCityPills() {
    const container = document.getElementById('cityPills');
    if (!container) return;
    container.innerHTML = CM.config.CITIES.map(c => {
      const active = CM.state.center.label === c.name;
      return `<button onclick="selectCity('${c.id}')"
        class="shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold transition ${
          active
            ? 'glass-btn-primary text-white'
            : 'glass-btn text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
        }">${c.name}</button>`;
    }).join('');
  }

  function updateFilterChipsUI() {
    const f = CM.state.filters;
    document.querySelectorAll('.status-filter-btn').forEach(btn => {
      const active = btn.dataset.status === f.status;
      btn.className = `status-filter-btn flex-1 py-1 px-2.5 rounded-full text-[11px] font-semibold transition ${
        active ? 'glass-btn-primary text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
      }`;
    });
    document.querySelectorAll('.conn-filter-btn').forEach(btn => {
      const active = btn.dataset.connector === f.connector;
      btn.className = `conn-filter-btn px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
        active ? 'glass-btn-primary text-white' : 'glass-btn text-slate-700 dark:text-slate-300'
      }`;
    });
    document.querySelectorAll('.power-filter-btn').forEach(btn => {
      const active = Number(btn.dataset.power) === f.minPower;
      btn.className = `power-filter-btn flex-1 py-1 px-2 rounded-full text-[11px] font-semibold transition ${
        active ? 'glass-btn-primary text-white' : 'glass-btn text-slate-700 dark:text-slate-300'
      }`;
    });

    let count = 0;
    if (f.status !== 'all') count++;
    if (f.connector !== 'all') count++;
    if (f.minPower > 0) count++;
    if (f.maxPrice < 0.999) count++;
    if (f.favoritesOnly) count++;

    const badge = document.getElementById('activeFilterCount');
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle('hidden', count === 0);
    }

    const favBtn = document.getElementById('favOnlyBtn');
    if (favBtn) favBtn.classList.toggle('text-amber-500', f.favoritesOnly);
  }

  function renderSummary() {
    const state = CM.state;
    const list = state.filtered;
    document.getElementById('summaryCount').textContent = list.length;
    if (list.length === 0) {
      document.getElementById('summaryCheapest').textContent = '—';
      document.getElementById('summaryAvailable').textContent = '0';
    } else {
      const cheapest = Math.min(...list.map(s => s.pricePerKwh));
      const totalAvail = list.reduce((sum, s) => sum + s.meta.free, 0);
      document.getElementById('summaryCheapest').textContent = cheapest === 0 ? 'Gratis' : `${cheapest.toFixed(2)}€`;
      document.getElementById('summaryAvailable').textContent = totalAvail;
    }
    const latest = state.stations[0]?.lastUpdated;
    document.getElementById('lastUpdatedLabel').textContent = state.isLoading
      ? 'Consultando fuente pública...'
      : `Actualizado: ${CM.utils.formatTime(latest)}`;
  }

  function renderStationList() {
    const state = CM.state;
    const { escapeHtml, formatPrice } = CM.utils;
    const { OPERATOR_COLORS } = CM.config;
    const container = document.getElementById('stationList');
    if (!container) return;

    if (state.isLoading && state.stations.length === 0) {
      const srcLabel = state.sourceMode === 'hybrid'
        ? 'REVE/NAP + OpenStreetMap'
        : (state.sourceMode === 'ocm' ? 'Open Charge Map' : 'OpenStreetMap');
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-16 px-6">
          <div class="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400 mb-3">
            <i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i>
          </div>
          <h3 class="font-semibold text-sm text-slate-800 dark:text-slate-100">Cargando estaciones...</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${srcLabel} · ${escapeHtml(state.center.label)}</p>
        </div>`;
      return;
    }

    if (state.filtered.length === 0) {
      const q = state.filters.search.trim();
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-12 px-6">
          <div class="w-11 h-11 rounded-2xl glass-card flex items-center justify-center text-slate-400 mb-3">
            <i data-lucide="search-x" class="w-5 h-5"></i>
          </div>
          <h3 class="font-semibold text-sm text-slate-800 dark:text-slate-100">Sin resultados aquí</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ${q ? `¿Ir a "${escapeHtml(q)}" en el mapa?` : 'Mueve el mapa o ajusta los filtros.'}
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2 mt-4">
            ${q ? `<button onclick="geocodeCurrentSearch()" class="glass-btn-primary px-4 py-1.5 rounded-full text-white text-xs font-semibold">Ir a "${escapeHtml(q)}"</button>` : ''}
            <button onclick="resetFilters()" class="glass-btn px-4 py-1.5 rounded-full text-slate-800 dark:text-slate-200 text-xs font-semibold">Limpiar</button>
          </div>
        </div>`;
      return;
    }

    container.innerHTML = state.filtered.map(s => {
      const isSel = state.selectedId === s.id;
      const isFav = state.favorites.includes(s.id);
      const opClass = OPERATOR_COLORS[s.operator] || 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/20';
      const connTypes = [...new Set(s.connectors.map(c => c.type))].join(' · ');
      const isFreePrice = Number(s.pricePerKwh) === 0;

      return `
        <article onclick="selectStation('${escapeHtml(s.id)}', true)"
          class="group cursor-pointer rounded-2xl p-3.5 glass-card ${isSel ? 'glass-card-active' : ''}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap mb-1.5">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${opClass}">${escapeHtml(s.operator)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.meta.badgeClass}">
                  ${escapeHtml(s.meta.badgeText)}
                </span>
              </div>
              <h3 class="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">${escapeHtml(s.name)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${escapeHtml(s.address)}</p>
            </div>
            <button onclick="event.stopPropagation(); toggleFavorite('${escapeHtml(s.id)}')" title="Favorito"
              class="p-1.5 rounded-full hover:bg-white/10 transition shrink-0 ${isFav ? 'text-amber-400' : 'text-slate-400/60 dark:text-slate-500'}">
              <i data-lucide="star" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
            </button>
          </div>

          <div class="flex items-end justify-between mt-3 pt-2.5 border-t border-slate-200/45 dark:border-sky-200/10">
            <div class="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span class="inline-flex items-center gap-1 font-medium">
                <i data-lucide="navigation" class="w-3 h-3 text-slate-400"></i>
                ${s.meta.distanceKm.toFixed(1)} km
              </span>
              <span class="inline-flex items-center gap-1 font-medium">
                <i data-lucide="zap" class="w-3 h-3 text-sky-400"></i>
                ${s.meta.maxPowerKw} kW
              </span>
              <span class="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[115px]">${escapeHtml(connTypes)}</span>
            </div>
            <div class="text-right leading-none shrink-0">
              <span class="text-sm font-bold ${isFreePrice ? 'text-teal-500 dark:text-teal-300' : 'text-slate-900 dark:text-white'}">${formatPrice(s.pricePerKwh, s.priceEstimated)}</span>
              ${isFreePrice ? '' : '<span class="text-[10px] text-slate-400">/kWh</span>'}
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function renderDetailPanel(s) {
    const state = CM.state;
    const { escapeHtml, formatPrice, formatTime } = CM.utils;
    const { OPERATOR_COLORS } = CM.config;
    const panel = document.getElementById('detailPanel');
    if (!panel) return;

    const isFav = state.favorites.includes(s.id);
    const opClass = OPERATOR_COLORS[s.operator] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
    const isFreePrice = Number(s.pricePerKwh) === 0;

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
      `<span class="px-2.5 py-1 rounded-full bg-white/50 dark:bg-abyss-950/45 border border-slate-200/50 dark:border-sky-200/10 text-[11px] font-medium text-slate-600 dark:text-slate-300">${escapeHtml(a)}</span>`
    ).join('');

    const tariffTitle = state.isDemo
      ? 'Tarifa simulada'
      : (s.priceEstimated ? 'Tarifa orientativa' : 'Tarifa pública');

    const sourceFooterLabel = state.isDemo
      ? 'Datos locales'
      : (s.sourceName || 'API pública');

    const isCheckingLive = state.liveCheckingId === s.id;
    const hasLiveProvider = Boolean((state.liveConfig.tomtomApiKey || '').trim() || (state.liveConfig.afirDynamicUrl || '').trim());
    const liveBadgeHtml = s.liveProvider
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/20 text-teal-700 dark:text-teal-200 border border-teal-400/35">En vivo · ${escapeHtml(s.liveProvider)}</span>`
      : '';

    panel.innerHTML = `
      <div class="px-4 py-3.5 border-b border-slate-200/50 dark:border-sky-200/10 flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap mb-1.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${opClass}">${escapeHtml(s.operator)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.meta.badgeClass}">${escapeHtml(s.meta.badgeText)}</span>
            ${liveBadgeHtml}
          </div>
          <h3 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">${escapeHtml(s.name)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(s.address)}, ${escapeHtml(s.city)} · ${s.meta.distanceKm.toFixed(1)} km</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button onclick="toggleFavorite('${escapeHtml(s.id)}')" class="p-1.5 rounded-full hover:bg-white/10 ${isFav ? 'text-amber-400' : 'text-slate-400'}">
            <i data-lucide="star" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
          </button>
          <button onclick="closeDetailPanel()" class="p-1.5 rounded-full hover:bg-white/10 text-slate-400">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <div class="p-4 overflow-y-auto custom-scroll space-y-4">
        <div class="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[10px] font-semibold text-sky-700 dark:text-sky-300 uppercase tracking-widest">${tariffTitle}</div>
            <div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">${escapeHtml(s.tariffNote || 'Según operador')}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold text-slate-900 dark:text-sky-200">${formatPrice(s.pricePerKwh, s.priceEstimated)}</div>
            ${isFreePrice ? '' : '<div class="text-[10px] font-medium text-sky-600 dark:text-sky-300/80">/kWh</div>'}
          </div>
        </div>

        <!-- Consulta de disponibilidad en vivo bajo demanda (TomTom / AFIR Dinámico) -->
        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <h4 class="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Conectores (${s.connectors.length})</h4>
            <button onclick="checkLiveAvailability('${escapeHtml(s.id)}')" ${isCheckingLive ? 'disabled' : ''}
              class="glass-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold text-sky-700 dark:text-sky-200 hover:border-sky-400/40 disabled:opacity-60">
              <i data-lucide="${isCheckingLive ? 'loader-2' : 'radio'}" class="w-3 h-3 ${isCheckingLive ? 'animate-spin' : 'text-teal-400'}"></i>
              <span>${isCheckingLive ? 'Consultando...' : (hasLiveProvider ? 'Ver en vivo' : 'Activar en vivo')}</span>
            </button>
          </div>
          <div class="space-y-2 max-h-44 overflow-y-auto custom-scroll pr-0.5">${connectorsHtml}</div>
        </div>

        ${amenitiesHtml ? `
        <div>
          <h4 class="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">Detalles</h4>
          <div class="flex flex-wrap gap-1.5">${amenitiesHtml}</div>
        </div>` : ''}

        <div class="text-[11px] text-slate-400 flex items-center justify-between pt-1">
          <span>${formatTime(s.lastUpdated)}</span>
          ${s.sourceUrl
            ? `<a href="${escapeHtml(s.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="text-sky-600 dark:text-sky-300 font-medium hover:underline">${escapeHtml(sourceFooterLabel)} ↗</a>`
            : `<span>${escapeHtml(sourceFooterLabel)}</span>`}
        </div>
      </div>

      <div class="px-4 py-3 border-t border-slate-200/50 dark:border-sky-200/10">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer"
          class="glass-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-white text-xs font-semibold">
          <i data-lucide="navigation-2" class="w-3.5 h-3.5"></i>
          Abrir ruta en Google Maps
        </a>
      </div>
    `;
    panel.classList.remove('hidden');
  }

  function applyFiltersAndRender() {
    const state = CM.state;
    const f = state.filters;
    const q = f.search.trim().toLowerCase();

    const enriched = state.stations.map(s => ({
      ...s,
      meta: CM.utils.computeStationMeta(s)
    }));

    state.filtered = enriched.filter(s => {
      if (f.favoritesOnly && !state.favorites.includes(s.id)) return false;
      if (f.status === 'available' && s.meta.free === 0) return false;
      if (f.connector !== 'all' && !s.connectors.some(c => c.type === f.connector)) return false;
      if (f.minPower > 0 && s.meta.maxPowerKw < f.minPower) return false;
      if (f.maxPrice < 0.999 && Number(s.pricePerKwh) > f.maxPrice + 0.0001) return false;
      if (q) {
        const hay = `${s.name} ${s.operator} ${s.address} ${s.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    state.filtered.sort((a, b) => {
      if (f.sort === 'price') return a.pricePerKwh - b.pricePerKwh || a.meta.distanceKm - b.meta.distanceKm;
      if (f.sort === 'power') return b.meta.maxPowerKw - a.meta.maxPowerKw || a.meta.distanceKm - b.meta.distanceKm;
      return a.meta.distanceKm - b.meta.distanceKm;
    });

    updateFilterChipsUI();
    renderSummary();
    renderStationList();
    CM.map.renderMarkers();
    refreshIcons();
  }

  function selectStation(id, fromList = false) {
    const state = CM.state;
    state.selectedId = id;
    const station = state.filtered.find(s => s.id === id)
      || state.stations.map(x => ({ ...x, meta: CM.utils.computeStationMeta(x) })).find(x => x.id === id);
    if (!station) return;

    if (fromList && window.innerWidth < 1024) {
      setMobileView('map');
    }

    CM.map.focusStation(station.lat, station.lng);
    renderStationList();
    CM.map.renderMarkers();
    renderDetailPanel(station);
    refreshIcons();
  }

  function closeDetailPanel() {
    CM.state.selectedId = null;
    document.getElementById('detailPanel')?.classList.add('hidden');
    renderStationList();
    CM.map.renderMarkers();
  }

  function setMobileView(mode) {
    CM.state.mobileView = mode;
    const sidebar = document.getElementById('sidebarPanel');
    const overlays = document.getElementById('mapOverlays');
    const icon = document.getElementById('mobileViewIcon');
    const text = document.getElementById('mobileViewText');

    if (window.innerWidth >= 1024) {
      sidebar?.classList.remove('hidden');
      overlays?.classList.remove('hidden');
      CM.map.invalidateSize(150);
      return;
    }

    if (mode === 'map') {
      sidebar?.classList.add('hidden');
      overlays?.classList.remove('hidden');
      icon.setAttribute('data-lucide', 'list');
      text.textContent = 'Ver lista';
      CM.map.invalidateSize(120);
    } else {
      sidebar?.classList.remove('hidden');
      overlays?.classList.add('hidden');
      icon.setAttribute('data-lucide', 'map');
      text.textContent = 'Ver mapa';
    }
    refreshIcons();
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
      localBadge.textContent = state.reveConfig.localStations.length > 0
        ? `Cargado: ${state.reveConfig.localFileName} (${state.reveConfig.localStations.length} puntos)`
        : 'Opcional: sube un .xml (DATEX II), .json (OCPI) o .geojson del NAP';
    }

    const proxyBadge = document.getElementById('proxyStatusBadge');
    if (proxyBadge) {
      CM.live.detectLocalProxy().then(ok => {
        proxyBadge.textContent = ok
          ? 'Conexión directa + Proxy local activo (OSM, OCM, TomTom y feeds REVE/NAP)'
          : 'Conexión directa activa · OpenStreetMap, Open Charge Map y TomTom funcionan sin servidor';
        proxyBadge.className = 'text-[11px] font-medium px-3 py-1.5 rounded-xl border bg-teal-500/15 border-teal-400/30 text-teal-700 dark:text-teal-200';
      });
    }

    document.getElementById('apiModal')?.classList.remove('hidden');
    refreshIcons();
  }

  function closeApiModal() {
    document.getElementById('apiModal')?.classList.add('hidden');
  }

  function clearSearchInputs() {
    CM.state.filters.search = '';
    const d = document.getElementById('searchInputDesktop');
    const m = document.getElementById('searchInputMobile');
    if (d) d.value = '';
    if (m) m.value = '';
    document.getElementById('clearSearchDesktop')?.classList.add('hidden');
    document.getElementById('clearSearchMobile')?.classList.add('hidden');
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
