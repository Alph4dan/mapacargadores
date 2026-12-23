/**
 * CargaMapa · Controlador de Interfaz (UI): tarjetas, filtros, detalle, modal y toasts
 */
(function (CM) {
  'use strict';

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    const styles = {
      info: 'bg-slate-900 text-white dark:bg-slate-800 border-slate-700',
      success: 'bg-emerald-600 text-white border-emerald-500',
      warning: 'bg-amber-500 text-white border-amber-400',
      error: 'bg-rose-600 text-white border-rose-500'
    };
    el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-xl border text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-300 translate-y-2 opacity-0 ${styles[type] || styles.info}`;
    el.textContent = message;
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
    if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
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
      badge.className = 'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 hover:opacity-90 transition w-fit mt-0.5';
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span id="dataModeBadgeText">Modo demo · Datos locales</span>';
    } else {
      const label = state.sourceMode === 'ocm'
        ? 'Datos públicos · Open Charge Map'
        : (state.sourceMode === 'custom' ? 'API propia conectada' : 'Datos públicos · OpenStreetMap');
      badge.className = 'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 hover:opacity-90 transition w-fit mt-0.5';
      badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span id="dataModeBadgeText">${label}</span>`;
    }
  }

  function renderCityPills() {
    const container = document.getElementById('cityPills');
    if (!container) return;
    container.innerHTML = CM.config.CITIES.map(c => {
      const active = CM.state.center.label === c.name;
      return `<button onclick="selectCity('${c.id}')"
        class="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition border ${
          active
            ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-600'
            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
        }">${c.name}</button>`;
    }).join('');
  }

  function updateFilterChipsUI() {
    const f = CM.state.filters;
    document.querySelectorAll('.status-filter-btn').forEach(btn => {
      const active = btn.dataset.status === f.status;
      btn.className = `status-filter-btn flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition ${
        active ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
      }`;
    });
    document.querySelectorAll('.conn-filter-btn').forEach(btn => {
      const active = btn.dataset.connector === f.connector;
      btn.className = `conn-filter-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
        active ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
      }`;
    });
    document.querySelectorAll('.power-filter-btn').forEach(btn => {
      const active = Number(btn.dataset.power) === f.minPower;
      btn.className = `power-filter-btn flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
        active ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-sm' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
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
      const srcLabel = state.sourceMode === 'ocm' ? 'Open Charge Map' : 'OpenStreetMap';
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-16 px-6">
          <div class="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-3">
            <i data-lucide="loader-2" class="w-6 h-6 animate-spin"></i>
          </div>
          <h3 class="font-bold text-sm text-slate-800 dark:text-slate-200">Cargando puntos de recarga públicos...</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Consultando ${srcLabel} en tiempo real para ${escapeHtml(state.center.label)}.</p>
        </div>`;
      return;
    }

    if (state.filtered.length === 0) {
      const q = state.filters.search.trim();
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center text-center py-12 px-6">
          <div class="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
            <i data-lucide="search-x" class="w-6 h-6"></i>
          </div>
          <h3 class="font-bold text-sm text-slate-800 dark:text-slate-200">No hay estaciones aquí con esos criterios</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ${q ? `¿Quieres mover el mapa a "${escapeHtml(q)}" y buscar cargadores públicos allí?` : 'Prueba a ampliar el mapa, pulsar "Buscar en esta zona" o limpiar los filtros.'}
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2 mt-4">
            ${q ? `<button onclick="geocodeCurrentSearch()" class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 transition">Ir a "${escapeHtml(q)}" en el mapa</button>` : ''}
            <button onclick="resetFilters()" class="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:opacity-90 transition">Limpiar filtros</button>
          </div>
        </div>`;
      return;
    }

    container.innerHTML = state.filtered.map(s => {
      const isSel = state.selectedId === s.id;
      const isFav = state.favorites.includes(s.id);
      const opClass = OPERATOR_COLORS[s.operator] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      const connTypes = [...new Set(s.connectors.map(c => c.type))].join(' · ');
      const isFreePrice = Number(s.pricePerKwh) === 0;

      return `
        <article onclick="selectStation('${escapeHtml(s.id)}', true)"
          class="group cursor-pointer rounded-2xl p-3.5 border transition-all duration-200 ${
            isSel
              ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-500 shadow-sm'
              : 'bg-white dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-md'
          }">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${opClass}">${escapeHtml(s.operator)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${s.meta.badgeClass}">
                  ${escapeHtml(s.meta.badgeText)}
                </span>
              </div>
              <h3 class="font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(s.name)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${escapeHtml(s.address)} · ${escapeHtml(s.city)}</p>
            </div>
            <button onclick="event.stopPropagation(); toggleFavorite('${escapeHtml(s.id)}')" title="Favorito"
              class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition shrink-0 ${isFav ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'}">
              <i data-lucide="star" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
            </button>
          </div>

          <div class="flex items-end justify-between mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/60">
            <div class="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span class="inline-flex items-center gap-1 font-semibold">
                <i data-lucide="navigation" class="w-3.5 h-3.5 text-slate-400"></i>
                ${s.meta.distanceKm.toFixed(1)} km
              </span>
              <span class="inline-flex items-center gap-1 font-semibold">
                <i data-lucide="zap" class="w-3.5 h-3.5 text-emerald-500"></i>
                ${s.meta.maxPowerKw} kW
              </span>
              <span class="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[125px]">${escapeHtml(connTypes)}</span>
            </div>
            <div class="text-right leading-none shrink-0">
              <span class="text-base font-extrabold ${isFreePrice ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}">${formatPrice(s.pricePerKwh, s.priceEstimated)}</span>
              ${isFreePrice ? '' : '<span class="text-[10px] font-medium text-slate-500 dark:text-slate-400">/kWh</span>'}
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
        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
        : c.status === 'Ocupado'
          ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
          : (c.status === 'Reservado' || c.status === 'Solo clientes')
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
            : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
      return `
        <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60">
          <div class="flex items-center gap-2.5">
            <span class="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] font-bold flex items-center justify-center">#${c.id}</span>
            <div>
              <div class="text-xs font-bold text-slate-900 dark:text-white">${escapeHtml(c.type)}</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400">Hasta ${c.maxPowerKw} kW</div>
            </div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge}">${escapeHtml(c.status)}</span>
        </div>`;
    }).join('');

    const amenitiesHtml = (s.amenities || []).map(a =>
      `<span class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">${escapeHtml(a)}</span>`
    ).join('');

    const tariffTitle = state.isDemo
      ? 'Tarifa simulada'
      : (s.priceEstimated ? 'Tarifa orientativa' : 'Tarifa pública');

    const sourceFooterLabel = state.isDemo
      ? 'Datos simulados'
      : `Fuente: ${s.sourceName || 'API pública'}`;

    panel.innerHTML = `
      <div class="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap mb-1">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${opClass}">${escapeHtml(s.operator)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${s.meta.badgeClass}">${escapeHtml(s.meta.badgeText)}</span>
          </div>
          <h3 class="font-extrabold text-base text-slate-900 dark:text-white leading-tight">${escapeHtml(s.name)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(s.address)}, ${escapeHtml(s.city)} · ${s.meta.distanceKm.toFixed(1)} km</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button onclick="toggleFavorite('${escapeHtml(s.id)}')" class="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 ${isFav ? 'text-amber-500' : 'text-slate-400'}">
            <i data-lucide="star" class="w-4 h-4 ${isFav ? 'fill-current' : ''}"></i>
          </button>
          <button onclick="closeDetailPanel()" class="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <div class="p-4 overflow-y-auto custom-scroll space-y-4">
        <div class="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-between gap-2">
          <div>
            <div class="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">${tariffTitle}</div>
            <div class="text-xs text-emerald-700/80 dark:text-emerald-200/80 mt-0.5">${escapeHtml(s.tariffNote || 'Según operador')} · ${escapeHtml(s.idleFee || 'Acceso público')}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">${formatPrice(s.pricePerKwh, s.priceEstimated)}</div>
            ${isFreePrice ? '' : '<div class="text-[10px] font-semibold text-emerald-600/80 dark:text-emerald-400/80">/kWh</div>'}
          </div>
        </div>

        <div>
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Conectores (${s.connectors.length})</h4>
          <div class="space-y-2 max-h-48 overflow-y-auto custom-scroll pr-0.5">${connectorsHtml}</div>
        </div>

        ${amenitiesHtml ? `
        <div>
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Detalles y servicios</h4>
          <div class="flex flex-wrap gap-1.5">${amenitiesHtml}</div>
        </div>` : ''}

        <div class="text-[11px] text-slate-400 flex items-center justify-between pt-1">
          <span>Actualizado: ${formatTime(s.lastUpdated)}</span>
          ${s.sourceUrl
            ? `<a href="${escapeHtml(s.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline">${escapeHtml(sourceFooterLabel)} ↗</a>`
            : `<span>${escapeHtml(sourceFooterLabel)}</span>`}
        </div>
      </div>

      <div class="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer"
          class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm transition">
          <i data-lucide="external-link" class="w-4 h-4"></i>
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
    const mapSec = document.getElementById('mapSection');
    const icon = document.getElementById('mobileViewIcon');
    const text = document.getElementById('mobileViewText');

    if (window.innerWidth >= 1024) {
      sidebar.classList.remove('hidden');
      mapSec.classList.remove('hidden');
      CM.map.invalidateSize(150);
      return;
    }

    if (mode === 'map') {
      sidebar.classList.add('hidden');
      mapSec.classList.remove('hidden');
      icon.setAttribute('data-lucide', 'list');
      text.textContent = 'Ver lista';
      CM.map.invalidateSize(120);
    } else {
      sidebar.classList.remove('hidden');
      mapSec.classList.add('hidden');
      icon.setAttribute('data-lucide', 'map');
      text.textContent = 'Ver mapa';
    }
    refreshIcons();
  }

  function toggleMobileView() {
    setMobileView(CM.state.mobileView === 'list' ? 'map' : 'list');
  }

  function openApiModal() {
    const ocmInput = document.getElementById('ocmApiKeyInput');
    if (ocmInput) ocmInput.value = CM.state.ocmApiKey || '';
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
