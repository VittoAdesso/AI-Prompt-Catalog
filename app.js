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
     * MÓDULO 4: ESTADO DE APLICACIÓN Y SERVICIOS (Clipboard & Toast)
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
        const inlineStyle = cloneDoc.querySelector('#app-styles');
        if (inlineStyle) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = './styles.css';
          inlineStyle.replaceWith(link);
        }
        const inlineScript = cloneDoc.querySelector('#app-script');
        if (inlineScript) {
          const dataScript = document.createElement('script');
          dataScript.src = './data.js';
          const appScript = document.createElement('script');
          appScript.src = './app.js';
          inlineScript.replaceWith(dataScript, appScript);
        }
        const indexHtml = '<!doctype html>\n' + cloneDoc.outerHTML;

        return {
          'index.html': {
            label: 'index.html',
            desc: 'Estructura HTML5 semántica + enlaces a styles.css, data.js y app.js',
            mime: 'text/html;charset=utf-8',
            content: indexHtml
          },
          'styles.css': {
            label: 'styles.css',
            desc: 'Tokens de diseño, scrollbars, animaciones de modales y variables',
            mime: 'text/css;charset=utf-8',
            content: cssContent
          },
          'data.js': {
            label: 'data.js',
            desc: 'Base de datos completa (Radar Semanal, Prompts Maestros, Backlog y Reglas)',
            mime: 'application/javascript;charset=utf-8',
            content: dataJs
          },
          'app.js': {
            label: 'app.js',
            desc: 'Módulos Store, Utils, State, Services, UI, Modals y controlador App',
            mime: 'application/javascript;charset=utf-8',
            content: appJs
          }
        };
      },

      exportModularProject() {
        const files = this.getModularFiles();
        Object.entries(files).forEach(([filename, fileObj], idx) => {
          setTimeout(() => this.downloadFile(fileObj.content, filename, fileObj.mime), idx * 250);
        });
        this.toast('✓ Descargando 4 archivos modulares (index.html, styles.css, data.js, app.js)');
      }
    };

    /**
     * ============================================================================
     * MÓDULO 5: RENDERIZADO DE INTERFAZ Y FILTRADO
     * ============================================================================
     */
    const NAV_ITEMS = [
      ['all', 'Todos los prompts', '◈'],
      ['favorites', 'Favoritos', '★'],
      ['daily', 'Uso diario / recurrente', '◷'],
      ['personal', 'Mis prompts', '✎'],
      ['utilities', 'Utilidades Copilot', '⌘'],
      ['tools', 'Por herramienta', '▦'],
      ['backlog', 'Backlog', '☷'],
      ['help', 'Gobernanza', '?'],
      ['data', 'Importar / Exportar', '⇅']
    ];

    const UI = {
      renderSidebar() {
        const allItems = State.getAll();
        const counts = {
          all: allItems.length,
          favorites: State.favorites.size,
          daily: allItems.filter(r => r.daily || r.frequency === 'Diario').length,
          personal: State.personal.length,
          utilities: allItems.filter(r => r.utility).length,
          tools: State.uniqueValues('primaryTool').length,
          backlog: BACKLOG.length,
          help: GOV.length
        };

        Utils.$('side').innerHTML = `
          <div class="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Explorar Biblioteca</div>
          <div class="space-y-1">
            ${NAV_ITEMS.map(([v, label, icon]) => {
              const active = State.view === v;
              const badge = counts[v] !== undefined
                ? `<span class="text-[11px] px-1.5 py-0.5 rounded-md ${active ? 'bg-brand-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">${counts[v]}</span>`
                : '';
              return `
                <button type="button" data-view="${v}" class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm transition ${
                  active
                    ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-200'
                }">
                  <span class="flex items-center gap-2.5 truncate">
                    <span class="w-4 text-center opacity-80">${icon}</span>
                    <span class="truncate">${label}</span>
                  </span>
                  ${badge}
                </button>
              `;
            }).join('')}
          </div>
        `;

        // Actualizar métricas laterales
        const readyCount = allItems.filter(r => !Utils.isPending(r)).length;
        const pendingCount = allItems.length - readyCount;
        Utils.$('statsGrid').innerHTML = `
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
            <div class="text-lg font-bold text-emerald-600 dark:text-emerald-400">${readyCount}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">Operativos</div>
          </div>
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
            <div class="text-lg font-bold text-amber-600 dark:text-amber-400">${pendingCount}</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400">Pendientes</div>
          </div>
        `;
      },

      renderChips() {
        const root = Utils.$('needs');
        if (!root) return;

        if (State.view === 'tools') {
          Utils.$('heroTitle').textContent = 'Explorar por Herramienta';
          Utils.$('heroSubtitle').textContent = 'Filtra rápidamente por ecosistema técnico: Copilot, Power Platform, Power BI o PowerShell.';
          root.innerHTML = `<button type="button" data-tool-chip="" class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
            !State.tool
              ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-500/50'
          }">Todas las herramientas</button>` +
          State.uniqueValues('primaryTool').map(t => `
            <button type="button" data-tool-chip="${Utils.esc(t)}" class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
              State.tool === t
                ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-500/50'
            }">${Utils.esc(t)}</button>
          `).join('');
        } else {
          Utils.$('heroTitle').textContent = '¿Qué necesitas hacer?';
          Utils.$('heroSubtitle').textContent = 'Selecciona una intención operativa y refina por herramienta, nivel o tipo de entrada.';
          root.innerHTML = `<button type="button" data-need="" class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
            !State.need
              ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-500/50'
          }">Todas las intenciones</button>` +
          NEEDS.map(n => `
            <button type="button" data-need="${Utils.esc(n)}" class="px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
              State.need === n
                ? 'bg-brand-500 text-white border-brand-500 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-500/50'
            }">${Utils.esc(n)}</button>
          `).join('');
        }
      },

      renderFilters() {
        const makeSelect = (id, label, key) => `
          <select id="${id}" class="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500/30 max-w-[190px]">
            <option value="">${label}</option>
            ${State.uniqueValues(key).map(v => `<option value="${Utils.esc(v)}" ${State[id] === v ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('')}
          </select>
        `;

        Utils.$('filters').innerHTML =
          makeSelect('tool', 'Herramienta: Todas', 'primaryTool') +
          makeSelect('level', 'Nivel: Todos', 'level') +
          makeSelect('freq', 'Frecuencia: Todas', 'frequency') +
          makeSelect('aud', 'Público: Todos', 'audience') +
          makeSelect('lang', 'Idioma: Todos', 'languages') +
          makeSelect('chat', 'Chat: Todos', 'chatContext') +
          makeSelect('input', 'Entrada: Todas', 'inputRequirements') +
          makeSelect('risk', 'Riesgo: Todos', 'riskLevel');
      },

      getFilteredRows() {
        const query = Utils.normalizeText(State.q);
        const levelRank = { 'Básico': 1, 'Intermedio': 2, 'Avanzado': 3 };

        const filtered = State.getAll().filter(record => {
          if (State.view === 'favorites' && !State.favorites.has(record.id)) return false;
          if (State.view === 'daily' && !record.daily && record.frequency !== 'Diario') return false;
          if (State.view === 'personal' && !record.personal) return false;
          if (State.view === 'utilities' && !record.utility) return false;
          if (State.readyOnly && Utils.isPending(record)) return false;

          if (State.need && record.need !== State.need) return false;
          if (State.tool && record.primaryTool !== State.tool) return false;
          if (State.level && record.level !== State.level) return false;
          if (State.freq && record.frequency !== State.freq) return false;
          if (State.aud && record.audience !== State.aud) return false;
          if (State.lang && !Utils.asArray(record.languages).includes(State.lang)) return false;
          if (State.chat && record.chatContext !== State.chat) return false;
          if (State.input && !Utils.asArray(record.inputRequirements).includes(State.input)) return false;
          if (State.risk && record.riskLevel !== State.risk) return false;

          if (!query) return true;

          const haystack = [
            record.id, record.title, record.description, record.need, record.primaryTool,
            record.level, record.frequency, record.audience, record.chatContext,
            record.riskLevel, record.source, record.status,
            ...Utils.asArray(record.languages),
            ...Utils.asArray(record.inputRequirements),
            ...Utils.asArray(record.prerequisites),
            ...Utils.asArray(record.placeholders),
            ...Utils.asArray(record.tags),
            ...Object.values(Utils.asObject(record.prompts))
          ].filter(Boolean).join(' ');

          return Utils.normalizeText(haystack).includes(query);
        });

        if (State.sortBy === 'title') {
          filtered.sort((a, b) => a.title.localeCompare(b.title, 'es'));
        } else if (State.sortBy === 'ready') {
          filtered.sort((a, b) => Number(Utils.isPending(a)) - Number(Utils.isPending(b)));
        } else if (State.sortBy === 'level') {
          filtered.sort((a, b) => (levelRank[a.level] || 9) - (levelRank[b.level] || 9));
        }

        return filtered;
      },

      renderCard(r) {
        const isPending = Utils.isPending(r);
        const isFav = State.favorites.has(r.id);
        const isFeatured = r.id === 'COP-001';
        const inputs = Utils.asArray(r.inputRequirements).slice(0, 2);
        const langs = Utils.asArray(r.languages);
        const promptPreview = Object.values(Utils.asObject(r.prompts)).find(Boolean) || '';
        const vars = Utils.extractVariables(promptPreview);

        if (State.layout === 'list') {
          return `
            <article class="bg-white dark:bg-slate-900 border ${isFeatured ? 'border-brand-500/50 ring-1 ring-brand-500/20' : 'border-slate-200/80 dark:border-slate-800'} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-brand-500/40 transition">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-mono font-semibold text-slate-400">${Utils.esc(r.id)}</span>
                  <span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${Utils.esc(r.primaryTool)}</span>
                  <span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${Utils.esc(r.level)}</span>
                  ${isPending ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">Pendiente</span>' : ''}
                  ${r.personal ? '<span class="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">Personal</span>' : ''}
                </div>
                <h3 class="font-bold text-sm text-slate-900 dark:text-white truncate">${Utils.esc(r.title)}</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 truncate">${Utils.esc(r.description)}</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-open="${Utils.esc(r.id)}" class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium">Detalle</button>
                <button type="button" data-copy="${Utils.esc(r.id)}" ${isPending ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold">Copiar</button>
                <button type="button" data-fav="${Utils.esc(r.id)}" class="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-sm ${isFav ? 'text-amber-500 border-amber-400/50 bg-amber-500/10' : 'text-slate-400 hover:text-amber-500'}">${isFav ? '★' : '☆'}</button>
              </div>
            </article>
          `;
        }

        return `
          <article class="card-hover bg-white dark:bg-slate-900 border ${isFeatured ? 'border-brand-500/60 ring-1 ring-brand-500/20' : 'border-slate-200/80 dark:border-slate-800'} rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-sm">
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">
                <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/10 text-brand-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-500/20">${Utils.esc(r.primaryTool)}</span>
                <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${Utils.esc(r.level)}</span>
                ${isPending
                  ? '<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">Pendiente</span>'
                  : '<span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">Listo</span>'
                }
                ${r.personal ? '<span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400">Personal</span>' : ''}
              </div>
              <span class="text-[11px] font-mono text-slate-400 shrink-0">${Utils.esc(r.id)}</span>
            </div>

            <div>
              <h3 class="font-bold text-base text-slate-900 dark:text-white leading-snug">${Utils.esc(r.title)}</h3>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">${Utils.esc(r.description)}</p>
            </div>

            <div class="flex flex-wrap gap-1.5 mt-auto pt-1">
              <span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-slate-500 dark:text-slate-400">Chat: ${Utils.esc(r.chatContext)}</span>
              ${inputs.map(x => `<span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-slate-500 dark:text-slate-400">${Utils.esc(x)}</span>`).join('')}
              ${vars.length ? `<span class="text-[11px] px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-blue-400 font-medium">${vars.length} variable${vars.length > 1 ? 's' : ''}</span>` : ''}
              <span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-slate-500 dark:text-slate-400">${Utils.esc(langs.join('/'))}</span>
            </div>

            <div class="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <button type="button" data-open="${Utils.esc(r.id)}" class="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition">Ver detalle</button>
              <button type="button" data-copy="${Utils.esc(r.id)}" ${isPending ? 'disabled' : ''} class="flex-1 py-2 px-3 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:pointer-events-none text-white text-xs font-semibold transition">Copiar</button>
              <button type="button" data-fav="${Utils.esc(r.id)}" class="w-9 h-9 rounded-xl border transition flex items-center justify-center text-base ${
                isFav
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500 hover:border-amber-400/50'
              }" title="${isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${isFav ? '★' : '☆'}</button>
            </div>
          </article>
        `;
      },

      render() {
        this.renderSidebar();
        this.renderChips();

        // Actualizar estado visual del botón "Solo listos"
        const readyDot = Utils.$('readyDot');
        const readyBtn = Utils.$('readyOnlyBtn');
        if (State.readyOnly) {
          readyDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
          readyBtn.classList.add('border-emerald-500/50', 'bg-emerald-500/10', 'text-emerald-700', 'dark:text-emerald-300');
        } else {
          readyDot.className = 'w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600';
          readyBtn.classList.remove('border-emerald-500/50', 'bg-emerald-500/10', 'text-emerald-700', 'dark:text-emerald-300');
        }

        const isCatalog = !['backlog', 'help'].includes(State.view);
        Utils.$('catalog').classList.toggle('hidden', !isCatalog);
        Utils.$('backlog').classList.toggle('hidden', State.view !== 'backlog');
        Utils.$('help').classList.toggle('hidden', State.view !== 'help');

        if (!isCatalog) return;

        const rows = this.getFilteredRows();
        const cardsEl = Utils.$('cards');
        cardsEl.className = State.layout === 'list'
          ? 'flex flex-col gap-2.5'
          : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';

        cardsEl.innerHTML = rows.length
          ? rows.map(r => this.renderCard(r)).join('')
          : `<div class="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <div class="text-2xl">🔍</div>
              <h3 class="font-bold text-slate-900 dark:text-white">No hay prompts que coincidan con los filtros</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">Prueba a limpiar los filtros o cambiar los términos de búsqueda.</p>
            </div>`;

        Utils.$('count').textContent = `${rows.length} resultado${rows.length === 1 ? '' : 's'}`;
      }
    };

    /**
     * ============================================================================
     * MÓDULO 6: CONTROLADOR DE MODALES (Detalle con Rellenador Vivo, Editor, Datos)
     * ============================================================================
     */
    const Modals = {
      toggle(id, open = true) {
        const el = Utils.$(id);
        if (el) el.classList.toggle('open', open);
      },

      confirm(title, message, onAccept) {
        Utils.$('confirmTitle').textContent = title;
        Utils.$('confirmMessage').textContent = message;
        this.toggle('confirmModal', true);
        Utils.$('confirmCancelBtn').onclick = () => this.toggle('confirmModal', false);
        Utils.$('confirmAcceptBtn').onclick = () => {
          this.toggle('confirmModal', false);
          onAccept();
        };
      },

      openDetail(id) {
        const r = State.getAll().find(x => x.id === id);
        if (!r) return;

        const isPending = Utils.isPending(r);
        const availableLangs = Object.entries(r.prompts || {}).filter(([, val]) => Boolean(val));
        let activeLang = availableLangs[0]?.[0] || 'es';

        Utils.$('dId').textContent = r.id;
        Utils.$('dt').textContent = r.title;
        Utils.$('dStatusBadge').innerHTML = isPending
          ? '<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">Pendiente de migración</span>'
          : '<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Operativo</span>';

        const getRawPrompt = (lang) => r.prompts?.[lang] || '';
        const variableValues = {};

        const renderPromptBox = () => {
          const raw = getRawPrompt(activeLang);
          if (!raw) {
            return '<span class="text-slate-400 italic">Pendiente de migración. Usa "Completar / Personalizar" para redactar este prompt.</span>';
          }
          // Escapar HTML y resaltar/sustituir variables 【...】 en tiempo real
          const escaped = Utils.esc(raw);
          return escaped.replace(/【([^】]+)】/g, (_, token) => {
            const key = token.trim();
            const customVal = variableValues[key];
            if (customVal && customVal.trim() !== '') {
              return `<span class="var-highlight">${Utils.esc(customVal)}</span>`;
            }
            return `<span class="var-highlight">【${Utils.esc(key)}】</span>`;
          });
        };

        const getFinalCopyText = () => {
          let text = getRawPrompt(activeLang);
          Object.entries(variableValues).forEach(([key, val]) => {
            if (val && val.trim() !== '') {
              text = text.split(`【${key}】`).join(val.trim());
            }
          });
          return text;
        };

        const detectedVars = Utils.extractVariables(getRawPrompt(activeLang));
        const stepsEntries = Object.entries(Utils.asObject(r.steps));

        Utils.$('db').innerHTML = `
          <div class="flex flex-wrap gap-1.5">
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-blue-400">${Utils.esc(r.need)}</span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">${Utils.esc(r.primaryTool)}</span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Nivel: ${Utils.esc(r.level)}</span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Chat: ${Utils.esc(r.chatContext)}</span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">Riesgo: ${Utils.esc(r.riskLevel)}</span>
          </div>

          <p class="text-slate-600 dark:text-slate-300 leading-relaxed">${Utils.esc(r.description)}</p>

          ${isPending ? `
            <div class="p-3.5 rounded-xl border-l-4 border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs">
              <strong>Pendiente de migración:</strong> Se conservan el título y metadatos originales sin inventar el texto faltante. Puedes redactar tu propia versión pulsando <em>"Completar / Personalizar"</em>.
            </div>
          ` : ''}

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-xs">
            <div><span class="text-slate-400 block">Frecuencia</span><strong class="text-slate-800 dark:text-slate-200">${Utils.esc(r.frequency)}</strong></div>
            <div><span class="text-slate-400 block">Público</span><strong class="text-slate-800 dark:text-slate-200">${Utils.esc(r.audience)}</strong></div>
            <div><span class="text-slate-400 block">Origen</span><strong class="text-slate-800 dark:text-slate-200">${Utils.esc(r.source)} ${r.historicalReference ? `(${Utils.esc(r.historicalReference)})` : ''}</strong></div>
            <div><span class="text-slate-400 block">Idiomas</span><strong class="text-slate-800 dark:text-slate-200">${Utils.esc(r.languages.join(', '))}</strong></div>
          </div>

          ${detectedVars.length ? `
            <div class="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">⚡ Rellenador rápido de variables</span>
                <span class="text-[11px] text-slate-500 dark:text-slate-400">Completa los campos y copia el prompt listo</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                ${detectedVars.map(v => `
                  <label class="block text-xs">
                    <span class="font-mono font-semibold text-slate-700 dark:text-slate-300">【${Utils.esc(v)}】</span>
                    <input type="text" data-var-input="${Utils.esc(v)}" placeholder="Escribe valor para ${Utils.esc(v)}…" class="mt-1 w-full px-3 py-1.5 rounded-lg border border-blue-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/40">
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Texto del Prompt</h3>
              <div class="flex items-center gap-2">
                ${r.languages.length > 1 ? `
                  <select id="dlang" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                    ${r.languages.map(l => `<option value="${l.toLowerCase()}" ${l.toLowerCase() === activeLang ? 'selected' : ''}>${l}</option>`).join('')}
                  </select>
                ` : ''}
                <button type="button" id="dcopyTop" ${isPending ? 'disabled' : ''} class="px-3 py-1 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-xs font-semibold transition">Copiar texto</button>
              </div>
            </div>
            <div id="dp" class="font-mono text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 max-h-[360px] overflow-y-auto">${renderPromptBox()}</div>
          </div>

          ${stepsEntries.length ? `
            <div class="space-y-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Flujo de Ejecución Recomendado</h3>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                ${stepsEntries.map(([stepTitle, stepDesc]) => `
                  <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs">
                    <div class="font-bold text-slate-800 dark:text-slate-200 mb-1">${Utils.esc(stepTitle)}</div>
                    <p class="text-slate-500 dark:text-slate-400">${Utils.esc(stepDesc)}</p>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${r.prerequisites.length ? `
            <div class="space-y-1.5">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Prerrequisitos</h3>
              <ul class="list-disc list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1">
                ${r.prerequisites.map(x => `<li>${Utils.esc(x)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          ${r.limits.length ? `
            <div class="space-y-1.5">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Consideraciones y Límites</h3>
              <ul class="list-disc list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1">
                ${r.limits.map(x => `<li>${Utils.esc(x)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          ${r.tags.length ? `
            <div class="flex flex-wrap gap-1.5">
              ${r.tags.map(t => `<span class="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">#${Utils.esc(t)}</span>`).join('')}
            </div>
          ` : ''}

          ${r.relatedPrompts.length ? `
            <div class="space-y-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Prompts Relacionados</h3>
              <div class="flex flex-wrap gap-2">
                ${r.relatedPrompts.map(relId => {
                  const relObj = State.getAll().find(y => y.id === relId);
                  return `<button type="button" data-open="${Utils.esc(relId)}" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-500 text-xs font-medium bg-white dark:bg-slate-800 transition">${Utils.esc(relObj ? `${relObj.id} · ${relObj.title}` : relId)}</button>`;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" id="dcopy" ${isPending ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-xs font-semibold transition">Copiar Prompt</button>
            <button type="button" id="dedit" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition">${r.personal ? 'Editar prompt' : (isPending ? 'Completar / Personalizar' : 'Personalizar copia')}</button>
            <button type="button" id="ddup" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition">Duplicar</button>
            ${r.personal ? '<button type="button" id="ddel" class="ml-auto px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold transition">Eliminar</button>' : ''}
          </div>
        `;

        this.toggle('detail', true);

        // Eventos dinámicos del detalle
        Utils.$('db').querySelectorAll('[data-var-input]').forEach(inp => {
          inp.oninput = (e) => {
            variableValues[e.target.dataset.varInput] = e.target.value;
            Utils.$('dp').innerHTML = renderPromptBox();
          };
        });

        const dl = Utils.$('dlang');
        if (dl) {
          dl.onchange = () => {
            activeLang = dl.value;
            Utils.$('dp').innerHTML = renderPromptBox();
          };
        }

        const handleCopy = () => Services.copyText(getFinalCopyText());
        Utils.$('dcopy').onclick = handleCopy;
        Utils.$('dcopyTop').onclick = handleCopy;
        Utils.$('dedit').onclick = () => this.openEditor(r.personal ? r.id : null, r);
        Utils.$('ddup').onclick = () => this.openEditor(null, r);

        if (Utils.$('ddel')) {
          Utils.$('ddel').onclick = () => {
            this.confirm(
              'Eliminar prompt personal',
              `¿Seguro que quieres eliminar "${r.title}"? Esta acción no se puede deshacer.`,
              () => {
                State.personal = State.personal.filter(x => x.id !== r.id);
                State.favorites.delete(r.id);
                State.persist();
                this.toggle('detail', false);
                UI.renderFilters();
                UI.render();
                Services.toast('Prompt personal eliminado');
              }
            );
          };
        }
      },

      openEditor(id = null, src = null) {
        this.toggle('detail', false);
        State.editId = id;
        const r = id ? State.personal.find(x => x.id === id) : src;
        Utils.$('et').textContent = id ? 'Editar prompt personal' : 'Añadir / personalizar prompt';

        const inputCls = 'mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40';

        Utils.$('form').innerHTML = `
          <label class="block"><span class="text-xs font-semibold text-slate-500">Título *</span>
            <input name="title" required value="${Utils.esc(r?.title || '')}" class="${inputCls}">
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Herramienta principal *</span>
            <input name="tool" required value="${Utils.esc(r?.primaryTool || 'Microsoft 365 Copilot')}" class="${inputCls}">
          </label>
          <label class="block sm:col-span-2"><span class="text-xs font-semibold text-slate-500">Descripción breve</span>
            <input name="desc" value="${Utils.esc(r?.description || '')}" class="${inputCls}">
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Necesidad operativa</span>
            <select name="need" class="${inputCls}">${NEEDS.map(n => `<option ${r?.need === n ? 'selected' : ''}>${Utils.esc(n)}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Nivel técnico</span>
            <select name="level" class="${inputCls}">${['Básico', 'Intermedio', 'Avanzado'].map(n => `<option ${r?.level === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Frecuencia</span>
            <select name="freq" class="${inputCls}">${['Diario', 'Recurrente', 'Una sola vez', 'Bajo demanda'].map(n => `<option ${r?.frequency === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Público objetivo</span>
            <input name="aud" value="${Utils.esc(r?.audience || 'Técnico / Funcional')}" class="${inputCls}">
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Contexto de chat</span>
            <select name="chat" class="${inputCls}">${['Nuevo', 'Continuar', 'Independiente'].map(n => `<option ${r?.chatContext === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Entrada requerida (separada por comas)</span>
            <input name="input" value="${Utils.esc((r?.inputRequirements || ['Texto']).join(', '))}" class="${inputCls}">
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Nivel de riesgo</span>
            <select name="risk" class="${inputCls}">${['Bajo', 'Medio', 'Alto'].map(n => `<option ${r?.riskLevel === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-xs font-semibold text-slate-500">Etiquetas / Tags (separadas por comas)</span>
            <input name="tags" value="${Utils.esc((r?.tags || []).join(', '))}" placeholder="Copilot, Excel, Agentes…" class="${inputCls}">
          </label>
          <label class="block sm:col-span-2"><span class="text-xs font-semibold text-slate-500">Prerrequisitos (uno por línea)</span>
            <textarea name="pre" rows="2" class="${inputCls}">${Utils.esc((r?.prerequisites || []).join('\n'))}</textarea>
          </label>
          <label class="block sm:col-span-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-slate-500">Texto del Prompt *</span>
              <span class="text-[11px] text-brand-600 dark:text-blue-400">Tip: Usa 【NOMBRE_VARIABLE】 para activar el rellenador rápido</span>
            </div>
            <textarea name="prompt" required rows="7" class="${inputCls} font-mono text-xs">${Utils.esc(Object.values(r?.prompts || {}).find(Boolean) || '')}</textarea>
          </label>
          <div class="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" class="close px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Cancelar</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm">Guardar prompt</button>
          </div>
        `;

        this.toggle('editor', true);
      },

      openDataModal() {
        Utils.$('dataBody').innerHTML = `
          <div class="space-y-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Copia de Seguridad y Sincronización JSON</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">Exporta o importa tus prompts personales y favoritos entre navegadores o equipos.</p>
            <div class="flex flex-wrap gap-2 pt-1">
              <button type="button" id="ex" class="px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold">Exportar mis prompts</button>
              <button type="button" id="bk" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold">Backup completo</button>
              <button type="button" id="im" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold">Importar y combinar</button>
              <button type="button" id="ir" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold">Importar y reemplazar</button>
            </div>
          </div>

          <div class="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 space-y-2">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">📦 Arquitectura Modular (Archivos separados)</h3>
              <span class="text-[11px] font-mono text-slate-500">HTML + CSS + JS</span>
            </div>
            <p class="text-xs text-slate-600 dark:text-slate-300">Descarga la aplicación desacoplada en 4 archivos independientes (<code class="font-mono">index.html</code>, <code class="font-mono">styles.css</code>, <code class="font-mono">data.js</code> y <code class="font-mono">app.js</code>) listos para editar o desplegar en cualquier servidor estático o SharePoint.</p>
            <button type="button" id="exportModularBtn" class="mt-1 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition">Descargar paquete modular (4 archivos)</button>
          </div>

          <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <span class="text-xs text-slate-500 dark:text-slate-400">Almacenamiento local aislado en este navegador.</span>
            <button type="button" id="reset" class="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold">Borrar datos locales</button>
          </div>
        `;

        this.toggle('data', true);

        Utils.$('ex').onclick = () => Services.downloadFile(JSON.stringify({ personal: State.personal, favorites: [...State.favorites] }, null, 2), 'mis_prompts.json');
        Utils.$('bk').onclick = () => Services.downloadFile(JSON.stringify({ personal: State.personal, favorites: [...State.favorites], theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light', exportedAt: new Date().toISOString() }, null, 2), 'backup_biblioteca.json');
        Utils.$('im').onclick = () => { State.importMode = 'merge'; Utils.$('file').click(); };
        Utils.$('ir').onclick = () => { State.importMode = 'replace'; Utils.$('file').click(); };
        Utils.$('exportModularBtn').onclick = () => Services.exportModularProject();
        Utils.$('reset').onclick = () => {
          this.confirm(
            'Borrar datos locales',
            'Se eliminarán únicamente tus prompts personales, favoritos y preferencias de tema guardados en este navegador. El catálogo maestro permanecerá intacto.',
            () => {
              State.personal = [];
              State.favorites = new Set();
              State.persist();
              Store.remove(STORAGE_KEYS.theme);
              document.documentElement.classList.remove('dark');
              this.toggle('data', false);
              UI.renderFilters();
              UI.render();
              Services.toast('Datos locales restablecidos');
            }
          );
        };
      },

      openCodeViewer(selectedFile = 'index.html') {
        const files = Services.getModularFiles();
        let currentTab = files[selectedFile] ? selectedFile : 'index.html';

        const renderTab = () => {
          const fileObj = files[currentTab];
          const lines = fileObj.content.split('\n').length;
          const kb = (new Blob([fileObj.content]).size / 1024).toFixed(1);

          Utils.$('modularTabs').innerHTML = Object.keys(files).map(name => `
            <button type="button" data-code-tab="${name}" class="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition ${
              currentTab === name
                ? 'bg-brand-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
            }">${name}</button>
          `).join('');

          Utils.$('modularFileMeta').textContent = `${lines} líneas · ${kb} KB`;
          Utils.$('downloadSingleModularBtn').textContent = `Descargar ${currentTab}`;
          Utils.$('modularCodeOutput').textContent = fileObj.content;

          Utils.$('modularTabs').querySelectorAll('[data-code-tab]').forEach(btn => {
            btn.onclick = () => {
              currentTab = btn.dataset.codeTab;
              renderTab();
            };
          });
        };

        renderTab();
        this.toggle('codeViewerModal', true);

        Utils.$('copyModularFileBtn').onclick = () => Services.copyText(files[currentTab].content);
        Utils.$('downloadSingleModularBtn').onclick = () => {
          const f = files[currentTab];
          Services.downloadFile(f.content, currentTab, f.mime);
        };
        Utils.$('downloadAllModularBtn').onclick = () => Services.exportModularProject();
      }
    };

    /**
     * ============================================================================
     * MÓDULO 7: CONTROLADOR PRINCIPAL Y EVENTOS (App)
     * ============================================================================
     */
    const App = {
      init() {
        // Tema inicial
        if (Store.get(STORAGE_KEYS.theme) === 'dark') {
          document.documentElement.classList.add('dark');
        }

        UI.renderFilters();
        this.renderStaticViews();
        UI.render();
        this.bindEvents();
      },

      renderStaticViews() {
        Utils.$('backlogCards').innerHTML = BACKLOG.map((item, idx) => `
          <article class="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div class="space-y-1.5">
              <span class="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">Idea #${idx + 1} · Backlog</span>
              <h3 class="font-bold text-sm text-slate-900 dark:text-white">${Utils.esc(item.title)}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">${Utils.esc(item.objective)}</p>
            </div>
            <button type="button" data-promote-backlog="${idx}" class="self-start text-xs font-semibold text-brand-600 dark:text-blue-400 hover:underline">+ Redactar como prompt personal →</button>
          </article>
        `).join('');

        Utils.$('gov').innerHTML = GOV.map(([rule, desc]) => `
          <article class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-1.5 shadow-sm">
            <h3 class="font-bold text-sm text-brand-600 dark:text-blue-400">${Utils.esc(rule)}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${Utils.esc(desc)}</p>
          </article>
        `).join('');
      },

      setView(v) {
        if (v === 'data') {
          Modals.openDataModal();
          return;
        }
        State.view = v;
        if (v !== 'all') State.need = '';
        if (v !== 'tools') State.tool = '';
        // Cerrar drawer móvil si estuviera abierto
        if (window.innerWidth < 1024) {
          Utils.$('sideWrapper').classList.add('hidden');
        }
        UI.render();
      },

      clearFilters() {
        Object.assign(State, {
          need: '', tool: '', level: '', freq: '', aud: '',
          lang: '', chat: '', input: '', risk: '', q: '', readyOnly: false
        });
        Utils.$('q').value = '';
        Utils.$('clearSearchBtn').classList.add('hidden');
        UI.renderFilters();
        UI.render();
      },

      bindEvents() {
        // Delegación de clics globales
        document.addEventListener('click', (e) => {
          const viewBtn = e.target.closest('[data-view]');
          if (viewBtn) return this.setView(viewBtn.dataset.view);

          const needBtn = e.target.closest('[data-need]');
          if (needBtn) {
            State.need = needBtn.dataset.need;
            State.view = 'all';
            return UI.render();
          }

          const toolChip = e.target.closest('[data-tool-chip]');
          if (toolChip) {
            State.tool = toolChip.dataset.toolChip;
            State.view = 'tools';
            return UI.render();
          }

          const openBtn = e.target.closest('[data-open]');
          if (openBtn) return Modals.openDetail(openBtn.dataset.open);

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
            return UI.render();
          }

          const promoteBtn = e.target.closest('[data-promote-backlog]');
          if (promoteBtn) {
            const item = BACKLOG[Number(promoteBtn.dataset.promoteBacklog)];
            if (item) {
              Modals.openEditor(null, {
                title: item.title,
                description: item.objective,
                need: 'Crear y construir',
                primaryTool: 'Microsoft 365 Copilot'
              });
            }
            return;
          }

          if (e.target.classList.contains('close')) {
            const modalEl = e.target.closest('.modal-backdrop');
            if (modalEl) Modals.toggle(modalEl.id, false);
          }
        });

        // Búsqueda instantánea
        const searchInput = Utils.$('q');
        const clearSearchBtn = Utils.$('clearSearchBtn');
        searchInput.oninput = (e) => {
          State.q = e.target.value;
          clearSearchBtn.classList.toggle('hidden', !State.q);
          UI.render();
        };
        clearSearchBtn.onclick = () => {
          searchInput.value = '';
          State.q = '';
          clearSearchBtn.classList.add('hidden');
          UI.render();
        };

        // Atajos de teclado (Ctrl+K / Escape)
        document.onkeydown = (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
          } else if (e.key === 'Escape') {
            document.querySelectorAll('.modal-backdrop.open').forEach(m => Modals.toggle(m.id, false));
          }
        };

        // Filtros, ordenación y cambio de vista
        Utils.$('filters').onchange = (e) => {
          if (e.target.id in State) {
            State[e.target.id] = e.target.value;
            UI.render();
          }
        };
        Utils.$('sortBy').onchange = (e) => {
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
        Utils.$('clear').onclick = () => this.clearFilters();
        Utils.$('readyOnlyBtn').onclick = () => {
          State.readyOnly = !State.readyOnly;
          UI.render();
        };

        // Menú móvil
        Utils.$('mobileMenuBtn').onclick = () => {
          Utils.$('sideWrapper').classList.toggle('hidden');
        };

        // Tema oscuro/claro
        Utils.$('theme').onclick = () => {
          document.documentElement.classList.toggle('dark');
          Store.set(STORAGE_KEYS.theme, document.documentElement.classList.contains('dark') ? 'dark' : 'light');
        };

        // Nuevo prompt
        Utils.$('new').onclick = () => Modals.openEditor();

        // Visor de arquitectura modular (4 archivos)
        Utils.$('openModularCodeBtn').onclick = () => Modals.openCodeViewer();

        // Guardar formulario del editor
        Utils.$('form').onsubmit = (e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          const old = State.editId ? State.personal.find(x => x.id === State.editId) : null;
          const id = old?.id || 'USR-' + Date.now().toString(36).toUpperCase();
          const record = Utils.normalizeRecord({
            id,
            title: d.title,
            description: d.desc,
            need: d.need,
            primaryTool: d.tool,
            level: d.level,
            frequency: d.freq,
            audience: d.aud,
            languages: ['ES'],
            chatContext: d.chat,
            inputRequirements: d.input.split(',').map(x => x.trim()).filter(Boolean),
            riskLevel: d.risk,
            prompts: { es: d.prompt },
            prerequisites: d.pre.split('\n').map(x => x.trim()).filter(Boolean),
            tags: d.tags.split(',').map(x => x.trim()).filter(Boolean),
            source: 'Personal',
            daily: d.freq === 'Diario',
            migrationStatus: 'ready',
            personal: true
          });

          State.personal = old
            ? State.personal.map(x => (x.id === id ? record : x))
            : State.personal.concat(record);

          State.persist();
          Modals.toggle('editor', false);
          State.view = 'personal';
          UI.renderFilters();
          UI.render();
          Services.toast('✓ Prompt guardado en Mis prompts');
        };

        // Copiar bloque de gobernanza
        Utils.$('copyGovBlockBtn').onclick = () => {
          const text = '[REGLAS DE GOBERNANZA DSI]\n' + GOV.map(([k, v]) => `- ${k}: ${v}`).join('\n');
          Services.copyText(text);
        };

        // Importar JSON
        Utils.$('file').onchange = (e) => {
          const file = e.target.files?.[0];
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
              Services.toast('Archivo JSON no válido o incompatible');
            }
          };
          reader.readAsText(file);
          e.target.value = '';
        };

        // Cerrar modales al hacer clic fuera
        document.querySelectorAll('.modal-backdrop').forEach(modal => {
          modal.onclick = (e) => {
            if (e.target === modal) Modals.toggle(modal.id, false);
          };
        });
      }
    };

    // Inicialización al cargar el DOM
    App.init();