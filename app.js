/**
 * app.js — Lógica Modular, Estado, Búsqueda, Modales y Eventos
 * Requiere cargar previamente data.js en index.html
 */
/**
     * ============================================================================
     * MÓDULO 1: CATALOG DATA (Base de conocimiento, Radar Semanal, Backlog y Gov)
     * ============================================================================
     */
    // Los datos (MASTER, BACKLOG, NEEDS, GOV) se cargan desde data.js

    /**
     * ============================================================================
     * MÓDULO 2: STORAGE & STATE MANAGEMENT (Persistencia segura en LocalStorage)
     * ============================================================================
     */
    const STORAGE_KEYS = {
      personal: 'biblio_personales_v1_1',
      favorites: 'biblio_favoritos_v1_1',
      theme: 'biblio_tema_v1_1'
    };

    const Store = {
      get(key) {
        try { return window.localStorage ? localStorage.getItem(key) : null; }
        catch { return null; }
      },
      set(key, val) {
        try {
          if (!window.localStorage) return false;
          localStorage.setItem(key, val);
          return true;
        } catch { return false; }
      },
      remove(key) {
        try { if (window.localStorage) localStorage.removeItem(key); }
        catch { /* ignorar */ }
      },
      loadJSON(key, fallback) {
        try {
          const raw = this.get(key);
          return raw === null ? fallback : JSON.parse(raw);
        } catch { return fallback; }
      }
    };

    /**
     * ============================================================================
     * MÓDULO 3: NORMALIZACIÓN DE ESQUEMA Y MOTOR DE BÚSQUEDA
     * ============================================================================
     */
    const Utils = {
      $(id) { return document.getElementById(id); },
      asArray(v) { return Array.isArray(v) ? v : (v === undefined || v === null || v === '' ? [] : [v]); },
      asObject(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; },
      esc(value = '') {
        return String(value).replace(/[&<>"']/g, ch => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[ch]);
      },
      normalizeText(value = '') {
        return String(value)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLocaleLowerCase('es')
          .replace(/\s+/g, ' ')
          .trim();
      },
      normalizeRecord(raw = {}) {
        const r = raw && typeof raw === 'object' ? raw : {};
        const languages = Utils.asArray(r.languages).filter(Boolean).map(x => String(x).toUpperCase());
        const prompts = Utils.asObject(r.prompts);
        return {
          id: String(r.id || ('USR-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase())),
          title: String(r.title || 'Sin título'),
          description: String(r.description || ''),
          need: String(r.need || 'Preparar y planificar'),
          primaryTool: String(r.primaryTool || 'Sin herramienta'),
          level: String(r.level || 'Intermedio'),
          frequency: String(r.frequency || 'Bajo demanda'),
          audience: String(r.audience || 'Todos'),
          languages: languages.length ? languages : ['ES'],
          chatContext: String(r.chatContext || 'Independiente'),
          inputRequirements: Utils.asArray(r.inputRequirements).filter(Boolean).map(String),
          riskLevel: String(r.riskLevel || 'Bajo'),
          prompts,
          prerequisites: Utils.asArray(r.prerequisites).filter(Boolean).map(String),
          placeholders: Utils.asArray(r.placeholders).filter(Boolean).map(String),
          steps: Utils.asObject(r.steps),
          limits: Utils.asArray(r.limits).filter(Boolean).map(String),
          source: String(r.source || 'Personal'),
          historicalReference: String(r.historicalReference || ''),
          status: String(r.status || 'Principal'),
          relatedPrompts: Utils.asArray(r.relatedPrompts).filter(Boolean).map(String),
          variants: Utils.asArray(r.variants).filter(Boolean).map(String),
          daily: Boolean(r.daily),
          utility: Boolean(r.utility),
          migrationStatus: String(r.migrationStatus || 'ready'),
          tags: Utils.asArray(r.tags).filter(Boolean).map(String),
          requiresConfirmation: Boolean(r.requiresConfirmation),
          requiresCurrentData: Boolean(r.requiresCurrentData),
          personal: Boolean(r.personal)
        };
      },
      isPending(record) {
        return record.migrationStatus === 'pending' || !Object.values(Utils.asObject(record.prompts)).some(Boolean);
      },
      extractVariables(promptText = '') {
        const matches = [...String(promptText).matchAll(/【([^】]+)】/g)];
        return [...new Set(matches.map(m => m[1].trim()))];
      }
    };

    /**
     * ============================================================================
     * MÓDULO 4: ESTADO DE APLICACIÓN Y SERVICIOS (Clipboard, Exportación Modular)
     * ============================================================================
     */
    const BASE_CATALOG = MASTER.map(Utils.normalizeRecord);

    const State = {
      personal: Utils.asArray(Store.loadJSON(STORAGE_KEYS.personal, [])).map(x => Utils.normalizeRecord({ ...x, personal: true })),
      favorites: new Set(Utils.asArray(Store.loadJSON(STORAGE_KEYS.favorites, [])).map(String)),
      view: 'all',
      need: '',
      tool: '',
      level: '',
      freq: '',
      aud: '',
      lang: '',
      chat: '',
      input: '',
      risk: '',
      q: '',
      readyOnly: false,
      sortBy: 'default',
      layout: 'grid',
      editId: null,
      importMode: 'merge',

      getAll() {
        return BASE_CATALOG.concat(this.personal);
      },
      persist() {
        const ok1 = Store.set(STORAGE_KEYS.personal, JSON.stringify(this.personal));
        const ok2 = Store.set(STORAGE_KEYS.favorites, JSON.stringify([...this.favorites]));
        return ok1 && ok2;
      },
      uniqueValues(key) {
        return [...new Set(this.getAll().flatMap(r => Utils.asArray(r[key])).filter(Boolean).map(String))]
          .sort((a, b) => a.localeCompare(b, 'es'));
      }
    };

    const Services = {
      toastTimer: null,
      toast(msg) {
        const el = Utils.$('toast');
        if (!el) return;
        el.innerHTML = `<span>${Utils.esc(msg)}</span>`;
        el.classList.remove('opacity-0', 'translate-y-2');
        el.classList.add('opacity-100', 'translate-y-0');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
          el.classList.add('opacity-0', 'translate-y-2');
          el.classList.remove('opacity-100', 'translate-y-0');
        }, 2200);
      },
      async copyText(text) {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            if (!document.execCommand('copy')) throw new Error('Fallback copy failed');
            ta.remove();
          }
          this.toast('✓ Copiado al portapapeles');
        } catch {
          this.toast('No se pudo copiar automáticamente; selecciona el texto.');
        }
      },
      downloadFile(content, filename, mime = 'application/json') {
        try {
          const blob = new Blob([content], { type: mime });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
          this.toast('Error al generar la descarga.');
        }
      },
      /**
       * Construye los 4 archivos separados (index.html, styles.css, data.js, app.js)
       * compatibles tanto con servidores web como con apertura directa (file://).
       */
      getModularFiles() {
        const cssContent = (document.getElementById('app-styles')?.textContent || '').trim();

        const dataJs = [
          '/**',
          ' * data.js — Catálogo Maestro de Prompts, Radar Semanal, Backlog y Gobernanza DSI',
          ' * Autor: Vittorio Adesso',
          ' */',
          `const RADAR_SEMANAL_PROMPT = ${JSON.stringify(RADAR_SEMANAL_PROMPT)};`,
          '',
          `const MASTER = ${JSON.stringify(MASTER, null, 2)};`,
          '',
          `const BACKLOG = ${JSON.stringify(BACKLOG, null, 2)};`,
          '',
          `const NEEDS = ${JSON.stringify(NEEDS, null, 2)};`,
          '',
          `const GOV = ${JSON.stringify(GOV, null, 2)};`
        ].join('\n');

        const fullScript = document.getElementById('app-script')?.textContent || '';
        const logicOnly = fullScript
          .replace(/const RADAR_SEMANAL_PROMPT =[\s\S]*?const GOV = \[[\s\S]*?\];/, '// Los datos (MASTER, BACKLOG, NEEDS, GOV) se cargan desde data.js')
          .trim();

        const appJs = [
          '/**',
          ' * app.js — Lógica Modular, Estado, Búsqueda, Modales y Eventos',
          ' * Requiere cargar previamente data.js en index.html',
          ' */',
          logicOnly
        ].join('\n');

        const cloneDoc = document.documentElement.cloneNode(true);
        // Asegurar que ningún modal abierto quede guardado en el HTML exportado
        cloneDoc.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));
        ['db', 'form', 'dataBody', 'modularTabs', 'modularCodeOutput'].forEach(id => {
          const el = cloneDoc.querySelector(`#${id}`);
          if (el) el.innerHTML = '';
        });

        const inlineStyle = cloneDoc.querySelector('#app-styles');
        if (inlineStyle) {
          const linkCss = document.createElement('link');
          linkCss.rel = 'stylesheet';
          linkCss.href = './styles.css';
          inlineStyle.replaceWith(linkCss);
        }

        const inlineScript = cloneDoc.querySelector('#app-script');
        if (inlineScript) {
          const sData = document.createElement('script');
          sData.src = './data.js';
          const sApp = document.createElement('script');
          sApp.src = './app.js';
          inlineScript.replaceWith(sData, sApp);
        }

        const indexHtml = '<!doctype html>\n' + cloneDoc.outerHTML;

        return {
          'index.html': { content: indexHtml, mime: 'text/html;charset=utf-8', desc: 'Estructura HTML5 semántica y enlaces a recursos' },
          'styles.css': { content: cssContent, mime: 'text/css;charset=utf-8', desc: 'Tokens de diseño, scrollbars, animaciones y resaltado' },
          'data.js': { content: dataJs, mime: 'application/javascript;charset=utf-8', desc: 'Catálogo maestro, Radar Semanal, Backlog y Gobernanza' },
          'app.js': { content: appJs, mime: 'application/javascript;charset=utf-8', desc: 'Motor de estado, búsqueda, modales e interactividad' }
        };
      },
      exportModularBundle() {
        const files = this.getModularFiles();
        Object.entries(files).forEach(([filename, file], idx) => {
          setTimeout(() => this.downloadFile(file.content, filename, file.mime), idx * 180);
        });
        this.toast('✓ Descargando paquete modular (index.html, styles.css, data.js, app.js)');
      }
    };

    /**
     * ============================================================================
     * MÓDULO 5: INTERFAZ Y RENDERIZADO (UI)
     * ============================================================================
     */
    const NAV_ITEMS = [
      ['all', 'Todos los prompts', '◈'],
      ['favorites', 'Favoritos', '★'],
      ['daily', 'Uso diario', '◷'],
      ['personal', 'Mis prompts', '✎'],
      ['utilities', 'Utilidades Copilot', '⌘'],
      ['tools', 'Por herramienta', '▦'],
      ['backlog', 'Backlog', '☷'],
      ['help', 'Gobernanza DSI', '?'],
      ['data', 'Importar / Exportar', '⇅']
    ];

    const UI = {
      renderNav() {
        const side = Utils.$('side');
        if (!side) return;
        const counts = {
          all: State.getAll().length,
          favorites: State.favorites.size,
          daily: State.getAll().filter(r => r.daily || r.frequency === 'Diario').length,
          personal: State.personal.length,
          utilities: State.getAll().filter(r => r.utility).length
        };

        side.innerHTML = `<div class="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Explorar</div>` +
          NAV_ITEMS.map(([v, label, icon]) => {
            const active = State.view === v;
            const badge = counts[v] !== undefined
              ? `<span class="ml-auto text-[11px] font-mono px-1.5 py-0.5 rounded-md ${active ? 'bg-brand-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">${counts[v]}</span>`
              : '';
            return `<button type="button" data-view="${v}" class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition mb-0.5 ${active ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-200'}">
              <span class="w-4 text-center opacity-80">${icon}</span>
              <span class="truncate">${label}</span>
              ${badge}
            </button>`;
          }).join('');
      },

      renderStats() {
        const grid = Utils.$('statsGrid');
        if (!grid) return;
        const all = State.getAll();
        const ready = all.filter(r => !Utils.isPending(r)).length;
        const metrics = [
          { label: 'Total', val: all.length, color: 'text-slate-900 dark:text-white' },
          { label: 'Operativos', val: ready, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Favoritos', val: State.favorites.size, color: 'text-amber-500' },
          { label: 'Personales', val: State.personal.length, color: 'text-brand-600 dark:text-blue-400' }
        ];
        grid.innerHTML = metrics.map(m => `
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div class="text-lg font-bold leading-none ${m.color}">${m.val}</div>
            <div class="text-[11px] text-slate-400 mt-1">${m.label}</div>
          </div>
        `).join('');
      },

      renderNeeds() {
        const root = Utils.$('needs');
        const title = Utils.$('heroTitle');
        const subtitle = Utils.$('heroSubtitle');
        if (!root) return;

        if (State.view === 'tools') {
          if (title) title.textContent = 'Explorar por Herramienta';
          if (subtitle) subtitle.textContent = 'Filtra rápidamente por plataforma de Microsoft 365, Power Platform o asistentes de IA.';
          root.innerHTML = `<button type="button" data-tool-chip="" class="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${!State.tool ? 'bg-brand-500 border-brand-500 text-white shadow-sm' : 'bg-slate-100/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-500/40'}">Todas las herramientas</button>` +
            State.uniqueValues('primaryTool').map(t =>
              `<button type="button" data-tool-chip="${Utils.esc(t)}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${State.tool === t ? 'bg-brand-500 border-brand-500 text-white shadow-sm' : 'bg-slate-100/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-500/40'}">${Utils.esc(t)}</button>`
            ).join('');
        } else {
          if (title) title.textContent = '¿Qué necesitas hacer?';
          if (subtitle) subtitle.textContent = 'Selecciona una intención operativa y refina por herramienta, nivel o tipo de entrada.';
          root.innerHTML = `<button type="button" data-need="" class="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${!State.need ? 'bg-brand-500 border-brand-500 text-white shadow-sm' : 'bg-slate-100/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-500/40'}">Todas</button>` +
            NEEDS.map(n =>
              `<button type="button" data-need="${Utils.esc(n)}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${State.need === n ? 'bg-brand-500 border-brand-500 text-white shadow-sm' : 'bg-slate-100/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-500/40'}">${Utils.esc(n)}</button>`
            ).join('');
        }
      },

      renderFilters() {
        const makeSelect = (id, label, key) => {
          const active = Boolean(State[id]);
          return `<select id="${id}" aria-label="${label}" class="px-2.5 py-1.5 rounded-xl border text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-brand-500/30 ${active ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/15 text-brand-700 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'}">
            <option value="">${label}: Todos</option>
            ${State.uniqueValues(key).map(v => `<option value="${Utils.esc(v)}" ${State[id] === v ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('')}
          </select>`;
        };

        Utils.$('filters').innerHTML =
          makeSelect('tool', 'Herramienta', 'primaryTool') +
          makeSelect('level', 'Nivel', 'level') +
          makeSelect('freq', 'Frecuencia', 'frequency') +
          makeSelect('aud', 'Público', 'audience') +
          makeSelect('lang', 'Idioma', 'languages') +
          makeSelect('chat', 'Chat', 'chatContext') +
          makeSelect('input', 'Entrada', 'inputRequirements') +
          makeSelect('risk', 'Riesgo', 'riskLevel');
      },

      getFilteredRows() {
        const query = Utils.normalizeText(State.q);
        const levelRank = { 'Básico': 1, 'Intermedio': 2, 'Avanzado': 3 };

        const filtered = State.getAll().filter(r => {
          if (State.view === 'favorites' && !State.favorites.has(r.id)) return false;
          if (State.view === 'daily' && !r.daily && r.frequency !== 'Diario') return false;
          if (State.view === 'personal' && !r.personal) return false;
          if (State.view === 'utilities' && !r.utility) return false;
          if (State.readyOnly && Utils.isPending(r)) return false;

          if (State.need && r.need !== State.need) return false;
          if (State.tool && r.primaryTool !== State.tool) return false;
          if (State.level && r.level !== State.level) return false;
          if (State.freq && r.frequency !== State.freq) return false;
          if (State.aud && r.audience !== State.aud) return false;
          if (State.lang && !Utils.asArray(r.languages).includes(State.lang)) return false;
          if (State.chat && r.chatContext !== State.chat) return false;
          if (State.input && !Utils.asArray(r.inputRequirements).includes(State.input)) return false;
          if (State.risk && r.riskLevel !== State.risk) return false;

          if (!query) return true;

          const haystack = [
            r.id, r.title, r.description, r.need, r.primaryTool, r.level,
            r.frequency, r.audience, r.chatContext, r.riskLevel, r.source,
            ...Utils.asArray(r.languages),
            ...Utils.asArray(r.inputRequirements),
            ...Utils.asArray(r.prerequisites),
            ...Utils.asArray(r.tags),
            ...Object.values(Utils.asObject(r.prompts))
          ].filter(Boolean).join(' ');

          return Utils.normalizeText(haystack).includes(query);
        });

        if (State.sortBy === 'ready') {
          filtered.sort((a, b) => Number(Utils.isPending(a)) - Number(Utils.isPending(b)));
        } else if (State.sortBy === 'title') {
          filtered.sort((a, b) => a.title.localeCompare(b.title, 'es'));
        } else if (State.sortBy === 'level') {
          filtered.sort((a, b) => (levelRank[a.level] || 9) - (levelRank[b.level] || 9));
        }

        return filtered;
      },

      renderCard(r) {
        const isPend = Utils.isPending(r);
        const isFav = State.favorites.has(r.id);
        const isRadar = r.id === 'COP-001';
        const inputs = Utils.asArray(r.inputRequirements).slice(0, 2);
        const langs = Utils.asArray(r.languages);

        const levelStyles = {
          'Básico': 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
          'Intermedio': 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
          'Avanzado': 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20'
        }[r.level] || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';

        if (State.layout === 'list') {
          return `
            <article class="bg-white dark:bg-slate-900 border ${isRadar ? 'border-brand-500/40 ring-1 ring-brand-500/15' : 'border-slate-200/80 dark:border-slate-800'} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm hover:border-brand-500/40 transition">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                  <span class="text-[11px] font-mono font-semibold text-slate-400">${Utils.esc(r.id)}</span>
                  <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400">${Utils.esc(r.primaryTool)}</span>
                  <span class="text-[11px] font-medium px-2 py-0.5 rounded-md border ${levelStyles}">${Utils.esc(r.level)}</span>
                  ${isPend ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300">Pendiente</span>' : ''}
                  ${r.personal ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">Personal</span>' : ''}
                </div>
                <h3 class="font-bold text-sm text-slate-900 dark:text-white truncate">${Utils.esc(r.title)}</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${Utils.esc(r.description)}</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-open="${Utils.esc(r.id)}" class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition">Detalle</button>
                <button type="button" data-copy="${Utils.esc(r.id)}" ${isPend ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${isPend ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400' : 'bg-brand-500 hover:bg-brand-600 text-white'}">Copiar</button>
                <button type="button" data-fav="${Utils.esc(r.id)}" class="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center justify-center text-sm ${isFav ? 'text-amber-500 border-amber-400/50' : 'text-slate-400'}" title="Favorito">${isFav ? '★' : '☆'}</button>
              </div>
            </article>
          `;
        }

        return `
          <article class="card-hover bg-white dark:bg-slate-900 border ${isRadar ? 'border-brand-500/45 ring-1 ring-brand-500/20' : 'border-slate-200/80 dark:border-slate-800'} rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-sm hover:shadow-md hover:border-brand-500/40">
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400">${Utils.esc(r.primaryTool)}</span>
                <span class="text-[11px] font-medium px-2 py-0.5 rounded-md border ${levelStyles}">${Utils.esc(r.level)}</span>
              </div>
              <span class="text-[11px] font-mono text-slate-400 shrink-0">${Utils.esc(r.id)}</span>
            </div>

            <div>
              <h3 class="font-bold text-base text-slate-900 dark:text-white leading-snug">${Utils.esc(r.title)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">${Utils.esc(r.description)}</p>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 mt-auto pt-1">
              <span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">Chat: ${Utils.esc(r.chatContext)}</span>
              ${inputs.map(x => `<span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${Utils.esc(x)}</span>`).join('')}
              <span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">${Utils.esc(langs.join('/'))}</span>
              ${isPend ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">Pendiente</span>' : ''}
              ${r.personal ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Personal</span>' : ''}
            </div>

            <div class="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
              <button type="button" data-open="${Utils.esc(r.id)}" class="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition">Detalle</button>
              <button type="button" data-copy="${Utils.esc(r.id)}" ${isPend ? 'disabled' : ''} class="flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition ${isPend ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400' : 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm shadow-brand-500/20'}">Copiar</button>
              <button type="button" data-fav="${Utils.esc(r.id)}" class="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center justify-center text-base transition ${isFav ? 'text-amber-500 border-amber-400/50 bg-amber-500/5' : 'text-slate-400'}" title="Marcar favorito">${isFav ? '★' : '☆'}</button>
            </div>
          </article>
        `;
      },

      render() {
        this.renderNav();
        this.renderStats();
        this.renderNeeds();

        const isCatalog = !['backlog', 'help'].includes(State.view);
        Utils.$('catalog').classList.toggle('hidden', !isCatalog);
        Utils.$('backlog').classList.toggle('hidden', State.view !== 'backlog');
        Utils.$('help').classList.toggle('hidden', State.view !== 'help');

        const clearBtn = Utils.$('clearSearchBtn');
        if (clearBtn) clearBtn.classList.toggle('hidden', !State.q);

        const readyBtn = Utils.$('readyOnlyBtn');
        const readyDot = Utils.$('readyDot');
        if (readyBtn && readyDot) {
          readyBtn.classList.toggle('border-emerald-500/50', State.readyOnly);
          readyBtn.classList.toggle('bg-emerald-500/10', State.readyOnly);
          readyBtn.classList.toggle('text-emerald-700', State.readyOnly);
          readyBtn.classList.toggle('dark:text-emerald-300', State.readyOnly);
          readyDot.className = `w-2 h-2 rounded-full ${State.readyOnly ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`;
        }

        if (!isCatalog) return;

        const rows = this.getFilteredRows();
        const cardsContainer = Utils.$('cards');
        cardsContainer.className = State.layout === 'list'
          ? 'flex flex-col gap-2.5'
          : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';

        cardsContainer.innerHTML = rows.length
          ? rows.map(r => this.renderCard(r)).join('')
          : `<div class="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <p class="text-base font-semibold text-slate-700 dark:text-slate-200">No se encontraron prompts con estos criterios</p>
              <p class="text-xs text-slate-400">Prueba a limpiar los filtros activos o amplía los términos de búsqueda.</p>
            </div>`;

        Utils.$('count').textContent = `${rows.length} resultado${rows.length === 1 ? '' : 's'}`;
      }
    };

    /**
     * ============================================================================
     * MÓDULO 6: CONTROLADOR DE MODALES (Detalle + Rellenador, Editor, Datos, Código)
     * ============================================================================
     */
    const Modals = {
      activeModularTab: 'index.html',

      toggle(id, open = true) {
        const el = Utils.$(id);
        if (!el) return;
        el.classList.toggle('open', open);
      },

      askConfirm({ title = 'Confirmar acción', message = '', confirmText = 'Confirmar' }) {
        return new Promise(resolve => {
          Utils.$('confirmTitle').textContent = title;
          Utils.$('confirmMessage').textContent = message;
          const acceptBtn = Utils.$('confirmAcceptBtn');
          const cancelBtn = Utils.$('confirmCancelBtn');
          acceptBtn.textContent = confirmText;

          const cleanup = (result) => {
            this.toggle('confirmModal', false);
            acceptBtn.onclick = null;
            cancelBtn.onclick = null;
            resolve(result);
          };

          acceptBtn.onclick = () => cleanup(true);
          cancelBtn.onclick = () => cleanup(false);
          this.toggle('confirmModal', true);
        });
      },

      openDetail(id) {
        const r = State.getAll().find(x => x.id === id);
        if (!r) return;

        const isPend = Utils.isPending(r);
        Utils.$('dId').textContent = r.id;
        Utils.$('dt').textContent = r.title;
        Utils.$('dStatusBadge').innerHTML = isPend
          ? '<span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-300">Pendiente de migración</span>'
          : '<span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">Operativo</span>';

        const availableLangs = Object.entries(r.prompts || {}).filter(([, val]) => Boolean(val));
        let currentLang = availableLangs[0]?.[0] || 'es';
        const getRawPrompt = (lang) => r.prompts?.[lang] || '';
        const variables = Utils.extractVariables(getRawPrompt(currentLang));
        const varValues = {};

        const renderPromptWithVars = (rawText) => {
          if (!rawText) return 'Pendiente de migración';
          return Utils.esc(rawText).replace(/【([^】]+)】/g, (_, key) => {
            const cleanKey = key.trim();
            const val = varValues[cleanKey];
            return val
              ? `<span class="var-highlight">${Utils.esc(val)}</span>`
              : `<span class="var-highlight">【${Utils.esc(cleanKey)}】</span>`;
          });
        };

        const getPlainPromptWithVars = (rawText) => {
          if (!rawText) return '';
          return rawText.replace(/【([^】]+)】/g, (_, key) => {
            const cleanKey = key.trim();
            return varValues[cleanKey] ? varValues[cleanKey] : `【${cleanKey}】`;
          });
        };

        const stepsEntries = Object.entries(Utils.asObject(r.steps));

        Utils.$('db').innerHTML = `
          <div class="flex flex-wrap gap-1.5">
            <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400">${Utils.esc(r.need)}</span>
            <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">${Utils.esc(r.primaryTool)}</span>
            <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Nivel: ${Utils.esc(r.level)}</span>
            <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Chat: ${Utils.esc(r.chatContext)}</span>
            <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Riesgo: ${Utils.esc(r.riskLevel)}</span>
          </div>

          <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${Utils.esc(r.description)}</p>

          ${isPend ? `<div class="p-3.5 rounded-xl border-l-4 border-amber-500 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
            <strong>Pendiente de migración:</strong> se conservan título y metadatos estructurales, pero no se ha inventado el texto faltante.
          </div>` : ''}

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-xs">
            <div><span class="text-slate-400 block">Frecuencia</span><strong class="text-slate-700 dark:text-slate-200">${Utils.esc(r.frequency)}</strong></div>
            <div><span class="text-slate-400 block">Público</span><strong class="text-slate-700 dark:text-slate-200">${Utils.esc(r.audience)}</strong></div>
            <div><span class="text-slate-400 block">Origen</span><strong class="text-slate-700 dark:text-slate-200">${Utils.esc(r.source)} ${r.historicalReference ? '(' + Utils.esc(r.historicalReference) + ')' : ''}</strong></div>
            <div><span class="text-slate-400 block">Entrada</span><strong class="text-slate-700 dark:text-slate-200">${Utils.esc(r.inputRequirements.join(', ') || 'Texto')}</strong></div>
          </div>

          ${variables.length > 0 && !isPend ? `
            <div class="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/80 dark:border-blue-800/50 space-y-2.5">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">⚡ Rellenador rápido de variables</span>
                <span class="text-[11px] text-slate-400">Se actualiza en vivo antes de copiar</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                ${variables.map(v => `
                  <label class="block text-xs">
                    <span class="font-mono font-semibold text-slate-700 dark:text-slate-300">【${Utils.esc(v)}】</span>
                    <input type="text" data-var-input="${Utils.esc(v)}" placeholder="Escribe valor para ${Utils.esc(v)}…" class="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/40">
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Contenido del Prompt</h3>
              ${r.languages.length > 1 ? `
                <select id="dlang" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
                  ${r.languages.map(l => `<option value="${l.toLowerCase()}">${l}</option>`).join('')}
                </select>
              ` : ''}
            </div>
            <div id="dp" class="whitespace-pre-wrap font-mono text-xs leading-relaxed p-4 rounded-xl bg-slate-900 text-slate-100 dark:bg-slate-950 border border-slate-800 max-h-[360px] overflow-y-auto">${renderPromptWithVars(getRawPrompt(currentLang))}</div>
          </div>

          ${stepsEntries.length ? `
            <div class="space-y-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Flujo de ejecución</h3>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                ${stepsEntries.map(([k, v]) => `
                  <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs">
                    <div class="font-bold text-brand-600 dark:text-blue-400 mb-1">${Utils.esc(k)}</div>
                    <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${Utils.esc(v)}</p>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${r.prerequisites.length ? `
            <div>
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Prerrequisitos</h3>
              <ul class="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                ${r.prerequisites.map(x => `<li>${Utils.esc(x)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          ${r.relatedPrompts.length ? `
            <div>
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Prompts relacionados</h3>
              <div class="flex flex-wrap gap-2">
                ${r.relatedPrompts.map(relId => {
                  const target = State.getAll().find(y => y.id === relId);
                  return `<button type="button" data-open="${Utils.esc(relId)}" class="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/15 text-slate-700 dark:text-slate-300 hover:text-brand-600 transition">${Utils.esc(target?.title || relId)}</button>`;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button id="dcopy" type="button" ${isPend ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl text-xs font-semibold bg-brand-500 hover:bg-brand-600 text-white shadow-sm transition disabled:opacity-40">Copiar prompt</button>
            <button id="dedit" type="button" class="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition">${r.personal ? 'Editar prompt' : 'Personalizar copia'}</button>
            <button id="ddup" type="button" class="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Duplicar</button>
            ${r.personal ? `<button id="ddel" type="button" class="ml-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition">Eliminar</button>` : ''}
          </div>
        `;

        this.toggle('detail', true);

        const dp = Utils.$('dp');
        const dl = Utils.$('dlang');
        if (dl) {
          dl.onchange = () => {
            currentLang = dl.value;
            dp.innerHTML = renderPromptWithVars(getRawPrompt(currentLang));
          };
        }

        Utils.$('db').querySelectorAll('[data-var-input]').forEach(inp => {
          inp.oninput = () => {
            varValues[inp.dataset.varInput] = inp.value;
            dp.innerHTML = renderPromptWithVars(getRawPrompt(currentLang));
          };
        });

        Utils.$('dcopy').onclick = () => {
          const textToCopy = getPlainPromptWithVars(getRawPrompt(currentLang));
          if (textToCopy) Services.copyText(textToCopy);
        };
        Utils.$('dedit').onclick = () => this.openEditor(r.personal ? r.id : null, r);
        Utils.$('ddup').onclick = () => this.openEditor(null, r);

        const delBtn = Utils.$('ddel');
        if (delBtn) {
          delBtn.onclick = async () => {
            const confirmed = await this.askConfirm({
              title: 'Eliminar prompt personal',
              message: `¿Seguro que deseas eliminar "${r.title}"? Esta acción no se puede deshacer.`,
              confirmText: 'Eliminar'
            });
            if (confirmed) {
              State.personal = State.personal.filter(x => x.id !== r.id);
              State.favorites.delete(r.id);
              State.persist();
              this.toggle('detail', false);
              UI.renderFilters();
              UI.render();
              Services.toast('Prompt personal eliminado');
            }
          };
        }
      },

      openEditor(editId = null, sourceRecord = null) {
        this.toggle('detail', false);
        State.editId = editId;
        const r = editId ? State.personal.find(x => x.id === editId) : sourceRecord;
        Utils.$('et').textContent = editId ? 'Editar prompt personal' : (sourceRecord ? 'Personalizar / Duplicar prompt' : 'Nuevo prompt personal');

        const inputCls = 'mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40';

        Utils.$('form').innerHTML = `
          <label class="block"><span class="text-xs font-semibold text-slate-500">Título *</span><input name="title" required value="${Utils.esc(r?.title || '')}" class="${inputCls}"></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Herramienta principal *</span><input name="tool" required placeholder="Ej. Microsoft 365 Copilot, Excel, PAD..." value="${Utils.esc(r?.primaryTool || '')}" class="${inputCls}"></label>
          <label class="block sm:col-span-2"><span class="text-xs font-semibold text-slate-500">Descripción breve</span><input name="desc" value="${Utils.esc(r?.description || '')}" class="${inputCls}"></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Necesidad</span><select name="need" class="${inputCls}">${NEEDS.map(n => `<option ${r?.need === n ? 'selected' : ''}>${Utils.esc(n)}</option>`).join('')}</select></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Nivel</span><select name="level" class="${inputCls}">${['Básico', 'Intermedio', 'Avanzado'].map(n => `<option ${r?.level === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Frecuencia</span><select name="freq" class="${inputCls}">${['Diario', 'Recurrente', 'Una sola vez', 'Bajo demanda'].map(n => `<option ${r?.frequency === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Público objetivo</span><input name="aud" value="${Utils.esc(r?.audience || 'Funcional')}" class="${inputCls}"></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Contexto de chat</span><select name="chat" class="${inputCls}">${['Nuevo', 'Continuar', 'Independiente'].map(n => `<option ${r?.chatContext === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Entrada requerida (separada por comas)</span><input name="input" value="${Utils.esc((r?.inputRequirements || ['Texto']).join(', '))}" class="${inputCls}"></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Nivel de riesgo</span><select name="risk" class="${inputCls}">${['Bajo', 'Medio', 'Alto'].map(n => `<option ${r?.riskLevel === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Idioma</span><input name="lang" value="${Utils.esc((r?.languages?.[0] || 'ES'))}" class="${inputCls}"></label>
          <div class="sm:col-span-2 flex flex-wrap gap-4 pt-1">
            <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" name="daily" ${r?.daily ? 'checked' : ''} class="rounded text-brand-500"> Marcar como Uso Diario
            </label>
            <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" name="utility" ${r?.utility ? 'checked' : ''} class="rounded text-brand-500"> Marcar como Utilidad Copilot
            </label>
          </div>
          <label class="block sm:col-span-2"><span class="text-xs font-semibold text-slate-500">Prerrequisitos (uno por línea)</span><textarea name="pre" rows="2" class="${inputCls}">${Utils.esc((r?.prerequisites || []).join('\n'))}</textarea></label>
          <label class="block sm:col-span-2"><span class="text-xs font-semibold text-slate-500">Prompt * <span class="font-normal text-slate-400">(Usa 【VARIABLE】 para generar campos rellenables)</span></span><textarea name="prompt" required rows="7" class="${inputCls} font-mono text-xs">${Utils.esc(Object.values(r?.prompts || {}).find(Boolean) || '')}</textarea></label>
          <div class="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" class="close px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Cancelar</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm">Guardar prompt</button>
          </div>
        `;

        this.toggle('editor', true);
      },

      openData() {
        Utils.$('dataBody').innerHTML = `
          <div class="space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Copia de seguridad y sincronización JSON</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">Exporta o importa tus prompts personales y favoritos entre navegadores o equipos.</p>
            <div class="flex flex-wrap gap-2">
              <button id="ex" type="button" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-500 hover:bg-brand-600 text-white transition">Exportar mis prompts</button>
              <button id="bk" type="button" class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Backup completo</button>
              <button id="im" type="button" class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Importar y combinar</button>
              <button id="ir" type="button" class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Importar y reemplazar</button>
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-brand-50/70 dark:bg-brand-500/10 border border-brand-500/20 space-y-2.5">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">📦 Arquitectura Modular (Archivos Separados)</h3>
              <span class="text-[11px] font-mono text-slate-400">HTML + CSS + JS</span>
            </div>
            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Descarga la aplicación desacoplada en 4 archivos independientes (<code class="font-mono">index.html</code>, <code class="font-mono">styles.css</code>, <code class="font-mono">data.js</code> y <code class="font-mono">app.js</code>) listos para editar o desplegar en cualquier servidor estático o SharePoint.
            </p>
            <button id="exportModularBtn" type="button" class="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition">
              Descargar paquete modular (4 archivos)
            </button>
          </div>

          <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span class="text-xs text-slate-400">Almacenamiento local aislado en este navegador.</span>
            <button id="reset" type="button" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition">Borrar datos locales</button>
          </div>
        `;

        this.toggle('data', true);

        Utils.$('ex').onclick = () => Services.downloadFile(JSON.stringify({ personal: State.personal, favorites: [...State.favorites] }, null, 2), 'mis_prompts.json');
        Utils.$('bk').onclick = () => Services.downloadFile(JSON.stringify({ personal: State.personal, favorites: [...State.favorites], theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light', exportedAt: new Date().toISOString() }, null, 2), 'backup_biblioteca.json');
        Utils.$('im').onclick = () => { State.importMode = 'merge'; Utils.$('file').click(); };
        Utils.$('ir').onclick = () => { State.importMode = 'replace'; Utils.$('file').click(); };
        Utils.$('exportModularBtn').onclick = () => Services.exportModularBundle();

        Utils.$('reset').onclick = async () => {
          const confirmed = await this.askConfirm({
            title: 'Borrar datos locales',
            message: 'Se eliminarán únicamente en este navegador tus prompts personales, favoritos y tema. El catálogo maestro integrado permanecerá intacto.',
            confirmText: 'Sí, borrar todo'
          });
          if (confirmed) {
            State.personal = [];
            State.favorites = new Set();
            State.persist();
            Store.remove(STORAGE_KEYS.theme);
            document.documentElement.classList.remove('dark');
            this.toggle('data', false);
            UI.renderFilters();
            UI.render();
            Services.toast('Datos locales eliminados');
          }
        };
      },

      openCodeViewer(initialTab = 'index.html') {
        const files = Services.getModularFiles();
        this.activeModularTab = files[initialTab] ? initialTab : 'index.html';

        const renderTabsAndCode = () => {
          const tabsEl = Utils.$('modularTabs');
          const codeEl = Utils.$('modularCodeOutput');
          const metaEl = Utils.$('modularFileMeta');
          if (!tabsEl || !codeEl) return;

          tabsEl.innerHTML = Object.keys(files).map(name => {
            const active = name === this.activeModularTab;
            return `<button type="button" data-mod-tab="${name}" class="px-3 py-1.5 rounded-lg font-mono text-xs font-semibold transition ${active ? 'bg-brand-500 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'}">${name}</button>`;
          }).join('');

          const current = files[this.activeModularTab];
          codeEl.textContent = current.content;
          if (metaEl) {
            const lines = current.content.split('\n').length;
            const kb = (new Blob([current.content]).size / 1024).toFixed(1);
            metaEl.textContent = `${lines} líneas · ${kb} KB`;
          }

          tabsEl.querySelectorAll('[data-mod-tab]').forEach(btn => {
            btn.onclick = () => {
              this.activeModularTab = btn.dataset.modTab;
              renderTabsAndCode();
            };
          });
        };

        renderTabsAndCode();
        this.toggle('codeViewerModal', true);

        Utils.$('copyModularFileBtn').onclick = () => {
          Services.copyText(files[this.activeModularTab].content);
        };
        Utils.$('downloadSingleModularBtn').onclick = () => {
          const f = files[this.activeModularTab];
          Services.downloadFile(f.content, this.activeModularTab, f.mime);
          Services.toast(`✓ Descargado ${this.activeModularTab}`);
        };
        Utils.$('downloadAllModularBtn').onclick = () => Services.exportModularBundle();
      }
    };

    /**
     * ============================================================================
     * MÓDULO 7: INICIALIZACIÓN Y EVENTOS GLOBALES
     * ============================================================================
     */
    const App = {
      init() {
        // Garantizar que ningún modal arranque abierto automáticamente
        document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));

        // Tema inicial
        if (Store.get(STORAGE_KEYS.theme) === 'dark') {
          document.documentElement.classList.add('dark');
        }

        // Renderizar secciones estáticas (Backlog y Gobernanza)
        Utils.$('backlogCards').innerHTML = BACKLOG.map(item => `
          <article class="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div>
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300">Pendiente</span>
              <h3 class="font-bold text-sm text-slate-900 dark:text-white mt-2">${Utils.esc(item.title)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${Utils.esc(item.objective)}</p>
            </div>
            <button type="button" data-promote-backlog="${Utils.esc(item.title)}" data-promote-obj="${Utils.esc(item.objective)}" class="self-start text-xs font-semibold text-brand-600 dark:text-blue-400 hover:underline">＋ Convertir en prompt</button>
          </article>
        `).join('');

        Utils.$('gov').innerHTML = GOV.map(([title, desc]) => `
          <article class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <h3 class="font-bold text-sm text-brand-600 dark:text-blue-400">${Utils.esc(title)}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">${Utils.esc(desc)}</p>
          </article>
        `).join('');

        UI.renderFilters();
        UI.render();
        this.bindEvents();
      },

      bindEvents() {
        // Delegación global de clics
        document.addEventListener('click', e => {
          const navBtn = e.target.closest('[data-view]');
          if (navBtn) {
            const v = navBtn.dataset.view;
            if (v === 'data') {
              Modals.openData();
              return;
            }
            State.view = v;
            if (v !== 'all') State.need = '';
            if (v !== 'tools') State.tool = '';
            UI.render();
            if (window.innerWidth < 1024) Utils.$('sideWrapper')?.classList.add('hidden');
            return;
          }

          const needChip = e.target.closest('[data-need]');
          if (needChip) {
            State.need = needChip.dataset.need;
            State.view = 'all';
            UI.render();
            return;
          }

          const toolChip = e.target.closest('[data-tool-chip]');
          if (toolChip) {
            State.tool = toolChip.dataset.toolChip;
            State.view = 'tools';
            UI.render();
            return;
          }

          const openBtn = e.target.closest('[data-open]');
          if (openBtn) {
            Modals.openDetail(openBtn.dataset.open);
            return;
          }

          const copyBtn = e.target.closest('[data-copy]');
          if (copyBtn) {
            const r = State.getAll().find(x => x.id === copyBtn.dataset.copy);
            if (r && !Utils.isPending(r)) {
              Services.copyText(Object.values(r.prompts).find(Boolean) || '');
            }
            return;
          }

          const favBtn = e.target.closest('[data-fav]');
          if (favBtn) {
            const id = favBtn.dataset.fav;
            State.favorites.has(id) ? State.favorites.delete(id) : State.favorites.add(id);
            State.persist();
            UI.render();
            return;
          }

          const promoteBtn = e.target.closest('[data-promote-backlog]');
          if (promoteBtn) {
            Modals.openEditor(null, {
              title: promoteBtn.dataset.promoteBacklog,
              description: promoteBtn.dataset.promoteObj,
              primaryTool: 'Microsoft 365 Copilot',
              need: 'Crear y construir'
            });
            return;
          }

          if (e.target.classList.contains('close')) {
            const modalEl = e.target.closest('.modal-backdrop');
            if (modalEl) Modals.toggle(modalEl.id, false);
          }
        });

        // Búsqueda y controles superiores
        Utils.$('q').oninput = e => { State.q = e.target.value; UI.render(); };
        Utils.$('clearSearchBtn').onclick = () => { State.q = ''; Utils.$('q').value = ''; UI.render(); };

        Utils.$('readyOnlyBtn').onclick = () => {
          State.readyOnly = !State.readyOnly;
          UI.render();
        };

        Utils.$('openModularCodeBtn').onclick = () => Modals.openCodeViewer('index.html');

        Utils.$('theme').onclick = () => {
          document.documentElement.classList.toggle('dark');
          Store.set(STORAGE_KEYS.theme, document.documentElement.classList.contains('dark') ? 'dark' : 'light');
        };

        Utils.$('new').onclick = () => Modals.openEditor();

        Utils.$('mobileMenuBtn').onclick = () => {
          Utils.$('sideWrapper').classList.toggle('hidden');
        };

        // Filtros, ordenación y vista
        Utils.$('filters').onchange = e => {
          if (e.target.id in State) {
            State[e.target.id] = e.target.value;
            UI.renderFilters();
            UI.render();
          }
        };

        Utils.$('sortBy').onchange = e => {
          State.sortBy = e.target.value;
          UI.render();
        };

        Utils.$('viewGridBtn').onclick = () => {
          State.layout = 'grid';
          Utils.$('viewGridBtn').className = 'px-2 py-1 rounded-md text-xs font-medium bg-white dark:bg-slate-700 text-brand-600 dark:text-white shadow-sm';
          Utils.$('viewListBtn').className = 'px-2 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400';
          UI.render();
        };

        Utils.$('viewListBtn').onclick = () => {
          State.layout = 'list';
          Utils.$('viewListBtn').className = 'px-2 py-1 rounded-md text-xs font-medium bg-white dark:bg-slate-700 text-brand-600 dark:text-white shadow-sm';
          Utils.$('viewGridBtn').className = 'px-2 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400';
          UI.render();
        };

        Utils.$('clear').onclick = () => {
          Object.assign(State, { need: '', tool: '', level: '', freq: '', aud: '', lang: '', chat: '', input: '', risk: '', q: '', readyOnly: false });
          Utils.$('q').value = '';
          UI.renderFilters();
          UI.render();
        };

        Utils.$('copyGovBlockBtn').onclick = () => {
          const rulesText = '[REGLAS DE GOBERNANZA DSI]\n' + GOV.map(([k, v]) => `- ${k}: ${v}`).join('\n');
          Services.copyText(rulesText);
        };

        // Guardar formulario de prompt personal
        Utils.$('form').onsubmit = e => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          const old = State.editId ? State.personal.find(x => x.id === State.editId) : null;
          const id = old?.id || 'USR-' + Date.now().toString(36).toUpperCase();
          const lang = (d.lang || 'ES').toLowerCase();

          const record = Utils.normalizeRecord({
            id,
            title: d.title,
            description: d.desc,
            need: d.need,
            primaryTool: d.tool,
            level: d.level,
            frequency: d.freq,
            audience: d.aud,
            languages: [(d.lang || 'ES').toUpperCase()],
            chatContext: d.chat,
            inputRequirements: d.input.split(',').map(x => x.trim()).filter(Boolean),
            riskLevel: d.risk,
            prompts: { [lang]: d.prompt },
            prerequisites: d.pre.split('\n').map(x => x.trim()).filter(Boolean),
            source: 'Personal',
            status: 'Principal',
            daily: d.daily === 'on' || d.freq === 'Diario',
            utility: d.utility === 'on',
            migrationStatus: 'ready',
            personal: true
          });

          State.personal = old ? State.personal.map(x => x.id === id ? record : x) : State.personal.concat(record);
          State.persist();
          Modals.toggle('editor', false);
          State.view = 'personal';
          UI.renderFilters();
          UI.render();
          Services.toast('✓ Prompt guardado en Mis prompts');
        };

        // Importar archivo JSON
        Utils.$('file').onchange = e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;

          const reader = new FileReader();
          reader.onload = () => {
            try {
              const parsed = JSON.parse(String(reader.result || ''));
              const incoming = Utils.asArray(parsed.personal).map(x => Utils.normalizeRecord({ ...x, personal: true }));
              const favs = Utils.asArray(parsed.favorites).map(String);

              if (State.importMode === 'replace') {
                State.personal = incoming;
                State.favorites = new Set(favs);
              } else {
                const map = new Map(State.personal.map(x => [x.id, x]));
                incoming.forEach(x => map.set(x.id, x));
                State.personal = [...map.values()];
                favs.forEach(x => State.favorites.add(x));
              }

              State.persist();
              Modals.toggle('data', false);
              UI.renderFilters();
              UI.render();
              Services.toast('✓ Importación completada');
            } catch {
              Services.toast('Error: Archivo JSON no válido o incompatible.');
            }
          };
          reader.readAsText(file);
        };

        // Cerrar modales al hacer clic fuera o con Escape
        document.querySelectorAll('.modal-backdrop').forEach(m => {
          m.onclick = e => {
            if (e.target === m && m.id !== 'confirmModal') Modals.toggle(m.id, false);
          };
        });

        document.onkeydown = e => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            Utils.$('q')?.focus();
            Utils.$('q')?.select();
          }
          if (e.key === 'Escape') {
            document.querySelectorAll('.modal-backdrop.open').forEach(m => {
              if (m.id !== 'confirmModal') Modals.toggle(m.id, false);
            });
          }
        };
      }
    };

    App.init();