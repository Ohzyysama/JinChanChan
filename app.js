/* 金铲铲 · 阵容工坊
 * 原生 Vue 3（CDN 全局构建）+ localStorage，无构建步骤。
 */
(function () {
  'use strict';

  const ENGINE = window.TraitEngine;
  const STORAGE_KEY = 'jcc-comp-workshop-v1';
  const ACTIVE_KEY = 'jcc-comp-workshop-active-season-v1';

  // ── 工具 ──────────────────────────────────────────────────────────────────
  function uid(prefix) {
    return `${prefix || 'id'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function clampInt(value, min, max, fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function uniqueStrings(values) {
    return [...new Set(asArray(values).map((v) => String(v == null ? '' : v).trim()).filter(Boolean))];
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9一-龥]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
  }

  function bootError(title, detail) {
    const el = document.getElementById('boot-message');
    if (!el) return;
    el.classList.add('boot-error');
    el.innerHTML = '';
    const mark = document.createElement('div');
    mark.className = 'boot-hex';
    mark.textContent = '!';
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = detail || '';
    el.append(mark, h, p);
  }

  // ── 数据规范化 / 迁移 ─────────────────────────────────────────────────────
  function normalizeChampion(raw, seasonId, index, usedIds) {
    if (!raw) return null;
    const source = typeof raw === 'string' ? { name: raw } : raw;
    const name = String(source.name || source.championName || '').trim();
    if (!name) return null;
    let id = String(source.id || source.apiName || `${seasonId}-champ-${index + 1}`);
    let suffix = 2;
    const base = id;
    while (usedIds.has(id)) id = `${base}-${suffix++}`;
    usedIds.add(id);
    const cost = clampInt(source.cost, 1, 7, 1);
    return {
      id,
      name,
      cost,
      traits: uniqueStrings(source.traits),
      avatar: String(source.avatar || source.icon || source.squareIcon || ''),
      aliases: uniqueStrings([name, source.title, ...asArray(source.aliases)]),
    };
  }

  function normalizeTrait(raw, index, usedIds) {
    if (!raw) return null;
    const source = typeof raw === 'string' ? { name: raw } : raw;
    const name = String(source.name || '').trim();
    if (!name) return null;
    let id = String(source.id || `trait-${slugify(name) || index}`);
    let suffix = 2;
    const base = id;
    while (usedIds.has(id)) id = `${base}-${suffix++}`;
    usedIds.add(id);
    const rawTiers = Array.isArray(source.tiers) && source.tiers.length
      ? source.tiers
      : asArray(source.effects);
    let tiers = ENGINE.normalizeTiers(rawTiers);
    if (!tiers.length) tiers = [{ minUnits: 1, style: 6 }];
    return {
      id,
      name,
      icon: String(source.icon || ''),
      desc: String(source.desc || ''),
      tiers,
    };
  }

  function normalizeItem(raw, seasonId, index, usedIds) {
    if (!raw) return null;
    const source = typeof raw === 'string' ? { name: raw } : raw;
    const name = String(source.name || '').trim();
    if (!name) return null;
    let id = String(source.id || source.apiName || `${seasonId}-item-${index + 1}`);
    let suffix = 2;
    const base = id;
    while (usedIds.has(id)) id = `${base}-${suffix++}`;
    usedIds.add(id);
    const grantTrait = String(source.grantTrait || source.grant || '').trim() || null;
    return {
      id,
      name,
      icon: String(source.icon || ''),
      type: source.type === 'emblem' || grantTrait ? 'emblem' : 'completed',
      grantTrait,
      desc: String(source.desc || ''),
    };
  }

  function normalizeComp(raw, context, index, usedIds) {
    if (!raw) return null;
    const source = typeof raw === 'string' ? { name: raw } : raw;
    const now = new Date().toISOString();
    let id = String(source.id || `comp-${index + 1}`);
    let suffix = 2;
    const base = id;
    while (usedIds.has(id)) id = `${base}-${suffix++}`;
    usedIds.add(id);

    const usedSlots = new Set();
    const units = [];
    const rawUnits = asArray(source.units);
    for (let i = 0; i < rawUnits.length && units.length < 28; i++) {
      const rawUnit = rawUnits[i];
      if (!rawUnit) continue;
      const champId = String(rawUnit.champId || rawUnit.championId || rawUnit.champ || '');
      if (!context.champIds.has(champId)) continue;
      let slot = Number(rawUnit.slot);
      if (!Number.isFinite(slot) || slot < 0 || slot > 27 || usedSlots.has(slot)) {
        slot = -1;
        for (let s = 0; s < 28; s++) {
          if (!usedSlots.has(s)) {
            slot = s;
            break;
          }
        }
      }
      if (slot < 0) continue;
      usedSlots.add(slot);
      const items = uniqueStrings(
        asArray(rawUnit.items).map((item) => (item && typeof item === 'object' ? item.id : item))
      ).filter((itemId) => context.itemIds.has(itemId)).slice(0, 3);
      units.push({
        slot,
        champId,
        star: clampInt(rawUnit.star, 1, 3, 1),
        items,
      });
    }
    units.sort((a, b) => a.slot - b.slot);

    return {
      id,
      name: String(source.name || '未命名阵容').trim() || '未命名阵容',
      description: String(source.description || ''),
      units,
      createdAt: String(source.createdAt || now),
      updatedAt: String(source.updatedAt || source.createdAt || now),
    };
  }

  function normalizeSeason(raw, index, usedSeasonIds) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || raw.title || `赛季 ${index + 1}`).trim() || `赛季 ${index + 1}`;
    let id = String(raw.id || `season-${index + 1}`);
    let suffix = 2;
    const base = id;
    while (usedSeasonIds.has(id)) id = `${base}-${suffix++}`;
    usedSeasonIds.add(id);

    const usedChampionIds = new Set();
    const champions = asArray(raw.champions)
      .map((champ, i) => normalizeChampion(champ, id, i, usedChampionIds))
      .filter(Boolean);

    const usedTraitIds = new Set();
    const traits = asArray(raw.traits)
      .map((trait, i) => normalizeTrait(trait, i, usedTraitIds))
      .filter(Boolean);

    const traitNames = new Set(traits.map((t) => t.name));
    for (const champ of champions) {
      for (const traitName of champ.traits) {
        if (traitNames.has(traitName)) continue;
        traitNames.add(traitName);
        let traitId = `trait-${slugify(traitName) || 'x'}`;
        let n = 2;
        const traitBase = traitId;
        while (usedTraitIds.has(traitId)) traitId = `${traitBase}-${n++}`;
        usedTraitIds.add(traitId);
        traits.push({
          id: traitId,
          name: traitName,
          icon: '',
          desc: '',
          tiers: [{ minUnits: 1, style: 6 }],
        });
      }
    }

    const usedItemIds = new Set();
    const items = asArray(raw.items)
      .map((item, i) => normalizeItem(item, id, i, usedItemIds))
      .filter(Boolean);

    const context = {
      champIds: new Set(champions.map((c) => c.id)),
      itemIds: new Set(items.map((i) => i.id)),
    };
    const usedCompIds = new Set();
    const comps = asArray(raw.comps)
      .map((comp, i) => normalizeComp(comp, context, i, usedCompIds))
      .filter(Boolean);

    return {
      id,
      tag: String(raw.tag || raw.shortName || name.slice(0, 4)).trim() || 'S?',
      name,
      subtitle: String(raw.subtitle || ''),
      source: String(raw.source || 'local'),
      sourceVersion: String(raw.sourceVersion || ''),
      champions,
      traits,
      items,
      comps,
    };
  }

  function blankSeason() {
    return {
      id: 'custom-blank',
      tag: '自定义',
      name: '自定义赛季',
      subtitle: '空白图鉴',
      source: 'local',
      sourceVersion: '',
      champions: [],
      traits: [],
      items: [],
      comps: [],
    };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawSeasons = Array.isArray(raw) ? raw : asArray(raw.seasons);
    const usedSeasonIds = new Set();
    let seasons = rawSeasons
      .map((season, i) => normalizeSeason(season, i, usedSeasonIds))
      .filter(Boolean);
    if (!seasons.length) {
      const blank = normalizeSeason(blankSeason(), 0, usedSeasonIds);
      seasons = blank ? [blank] : [];
    }
    if (!seasons.length) return null;
    let defaultSeasonId = String(raw.defaultSeasonId || '');
    if (!seasons.some((s) => s.id === defaultSeasonId)) {
      const withComps = seasons.find((s) => s.comps.length);
      defaultSeasonId = (withComps || seasons[0]).id;
    }
    return {
      format: String(raw.format || 'jcc-comp-data'),
      version: Number(raw.version) || 1,
      generatedAt: String(raw.generatedAt || new Date().toISOString()),
      defaultSeasonId,
      source: raw.source && typeof raw.source === 'object' ? raw.source : { name: 'local' },
      deletedCompIds: uniqueStrings(raw.deletedCompIds),
      seasons,
    };
  }

  /**
   * 合并一个「同 ID」赛季：
   * - 图鉴（弈子 / 羁绊 / 装备）优先使用 data/defaultData.js 的最新版本；
   * - 阵容按 ID 合并：默认预设阵容 + 用户本地阵容，用户版本优先；
   * - deletedCompIds 记录用户主动删除的预设阵容，避免更新后又被加回来。
   */
  function mergeSeasonWithSaved(defaultSeason, savedSeason, deletedCompIds) {
    const champions = defaultSeason.champions.length ? defaultSeason.champions : savedSeason.champions;
    const traits = defaultSeason.traits.length ? defaultSeason.traits : savedSeason.traits;
    const items = defaultSeason.items.length ? defaultSeason.items : savedSeason.items;

    const comps = new Map();
    for (const comp of defaultSeason.comps) {
      if (deletedCompIds.has(comp.id)) continue;
      comps.set(comp.id, comp);
    }
    for (const comp of savedSeason.comps) {
      comps.set(comp.id, comp);
    }

    return {
      ...defaultSeason,
      champions,
      traits,
      items,
      comps: [...comps.values()],
    };
  }

  function mergeSavedWithDefault(savedRaw, defaultData) {
    const saved = normalizeData(savedRaw);
    if (!saved) return defaultData;
    const deletedCompIds = new Set(asArray(saved.deletedCompIds));
    const savedById = new Map(saved.seasons.map((s) => [s.id, s]));
    const defaultIds = new Set(defaultData.seasons.map((s) => s.id));

    // 以默认数据为骨架：新增赛季自动出现；同 ID 赛季更新图鉴，同时保留本地阵容
    const seasons = defaultData.seasons.map((season) => {
      const savedSeason = savedById.get(season.id);
      return savedSeason
        ? mergeSeasonWithSaved(season, savedSeason, deletedCompIds)
        : season;
    });
    for (const season of saved.seasons) {
      if (!defaultIds.has(season.id)) seasons.push(season);
    }

    return normalizeData({
      ...defaultData,
      defaultSeasonId: saved.defaultSeasonId || defaultData.defaultSeasonId,
      deletedCompIds: [...deletedCompIds],
      seasons,
    }) || defaultData;
  }

  function loadInitialData() {
    const defaultData = normalizeData(window.DEFAULT_DATA) || normalizeData({ seasons: [] });
    let data = defaultData;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && Array.isArray(saved.seasons) && saved.seasons.length) {
          data = mergeSavedWithDefault(saved, defaultData);
        }
      }
    } catch (err) {
      console.warn('[JCC] 读取本地数据失败，使用默认数据：', err);
    }
    let active = '';
    try {
      active = localStorage.getItem(ACTIVE_KEY) || '';
    } catch (err) {
      /* ignore */
    }
    if (!data.seasons.some((s) => s.id === active)) {
      active = data.defaultSeasonId;
    }
    if (!data.seasons.some((s) => s.id === active)) active = data.seasons[0].id;
    return { data, active };
  }

  // ── 棋盘坐标 ──────────────────────────────────────────────────────────────
  function buildBoardCells() {
    const cells = [];
    const xStep = 13.278; // 0.97 / 7.305
    const xOffset = 6.639;
    const yStep = 23.077; // 0.866 / 3.7527
    for (let slot = 0; slot < 28; slot++) {
      const row = Math.floor(slot / 7);
      const col = slot % 7;
      cells.push({
        slot,
        row,
        col,
        style: {
          left: `${(col * xStep + (row % 2 ? xOffset : 0)).toFixed(3)}%`,
          top: `${(row * yStep).toFixed(3)}%`,
        },
      });
    }
    return cells;
  }

  // ── 启动检查 ──────────────────────────────────────────────────────────────
  if (typeof Vue === 'undefined') {
    bootError('Vue 3 加载失败', '请检查网络后刷新页面，或把 Vue 的 CDN 文件下载到本地并修改 index.html。');
    return;
  }
  if (!ENGINE) {
    bootError('羁绊计算引擎加载失败', '请确认 engine.js 与 index.html 在同一目录。');
    return;
  }
  if (!window.DEFAULT_DATA || !Array.isArray(window.DEFAULT_DATA.seasons)) {
    bootError('默认数据加载失败', '请确认 data/defaultData.js 存在，并且是由 scripts/fetch_seasons.mjs 生成的完整文件。');
    return;
  }

  const { createApp } = Vue;

  const app = createApp({
    data() {
      const loaded = loadInitialData();
      return {
        data: loaded.data,
        activeSeasonId: loaded.active,
        view: 'home',
        activeCompId: null,
        editMode: false,
        sideTab: 'champs',
        compSearch: '',
        champSearch: '',
        champCost: 0,
        champTrait: '',
        itemType: 'completed',
        itemSearch: '',
        selectedSlot: null,
        moveFromSlot: null,
        draggingSlot: null,
        dragOverSlot: null,
        toast: null,
        toastTimer: null,
        saveTimer: null,
        modal: null,
        manageTab: 'export',
        showExportText: false,
        exportText: '',
        importText: '',
        seasonForm: { name: '', tag: '', json: '' },
        boardCells: buildBoardCells(),
        bootHidden: false,
      };
    },

    computed: {
      season() {
        const seasons = this.data.seasons;
        return seasons.find((s) => s.id === this.activeSeasonId) || seasons[0];
      },
      champMap() {
        return new Map(this.season.champions.map((c) => [c.id, c]));
      },
      itemMap() {
        return new Map(this.season.items.map((i) => [i.id, i]));
      },
      comp() {
        if (!this.activeCompId) return null;
        return this.season.comps.find((c) => c.id === this.activeCompId) || null;
      },
      traits() {
        return this.comp ? ENGINE.calculateTraits(this.comp, this.season) : [];
      },
      activeTraitCount() {
        return this.traits.filter((t) => t.active).length;
      },
      totalEquipped() {
        if (!this.comp) return 0;
        return this.comp.units.reduce((sum, unit) => sum + asArray(unit.items).length, 0);
      },
      totalComps() {
        return this.data.seasons.reduce((sum, season) => sum + asArray(season.comps).length, 0);
      },
      totalChampions() {
        return this.data.seasons.reduce((sum, season) => sum + asArray(season.champions).length, 0);
      },
      displayComps() {
        const query = this.compSearch.trim().toLowerCase();
        const result = [];
        for (const comp of this.season.comps) {
          if (query && !this.compMatches(comp, query)) continue;
          const units = asArray(comp.units)
            .map((unit) => {
              const champ = this.champMap.get(unit.champId);
              if (!champ) return null;
              const items = asArray(unit.items)
                .map((itemId) => this.itemMap.get(itemId))
                .filter(Boolean)
                .slice(0, 3);
              return { unit, champ, items };
            })
            .filter(Boolean)
            .sort((a, b) => a.unit.slot - b.unit.slot);
          const traits = ENGINE.calculateTraits(comp, this.season);
          result.push({
            comp,
            units,
            traits,
            activeTraits: traits.filter((t) => t.active).length,
          });
        }
        result.sort((a, b) => {
          const au = a.comp.updatedAt || '';
          const bu = b.comp.updatedAt || '';
          if (au !== bu) return bu.localeCompare(au);
          return a.comp.name.localeCompare(b.comp.name, 'zh-Hans-CN');
        });
        return result;
      },
      filteredChamps() {
        let list = this.season.champions.slice();
        if (this.champCost) list = list.filter((c) => c.cost === this.champCost);
        if (this.champTrait) list = list.filter((c) => c.traits.includes(this.champTrait));
        const query = this.champSearch.trim().toLowerCase();
        if (query) {
          list = list.filter((champ) => {
            const hay = [champ.name, ...(champ.aliases || []), ...(champ.traits || [])]
              .join(' ')
              .toLowerCase();
            return hay.includes(query);
          });
        }
        return list.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hans-CN'));
      },
      filteredItems() {
        let list = this.season.items.filter((item) => item.type === this.itemType);
        const query = this.itemSearch.trim().toLowerCase();
        if (query) {
          list = list.filter((item) => {
            return [item.name, item.grantTrait || '', item.desc || '']
              .join(' ')
              .toLowerCase()
              .includes(query);
          });
        }
        return list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
      },
      traitOptions() {
        const seen = new Set();
        const list = [];
        for (const trait of this.season.traits) {
          if (seen.has(trait.name)) continue;
          seen.add(trait.name);
          list.push(trait);
        }
        return list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
      },
      selectedUnit() {
        if (!this.comp || this.selectedSlot == null) return null;
        const unit = this.comp.units.find((u) => u.slot === this.selectedSlot);
        if (!unit) return null;
        const champ = this.champMap.get(unit.champId);
        if (!champ) return null;
        return { unit, champ, slot: this.selectedSlot };
      },
      selectedEmpty() {
        return this.selectedSlot != null && !this.selectedUnit;
      },
      seasonCompCount() {
        return this.season.comps.length;
      },
    },

    watch: {
      data: {
        deep: true,
        handler() {
          this.scheduleSave();
        },
      },
      activeSeasonId(value) {
        try {
          localStorage.setItem(ACTIVE_KEY, value);
        } catch (err) {
          /* ignore */
        }
      },
    },

    mounted() {
      window.addEventListener('keydown', this.onKeydown);
      this.$nextTick(() => {
        const boot = document.getElementById('boot-message');
        if (boot) boot.style.display = 'none';
        this.bootHidden = true;
        window.__JCC_READY__ = true;
        // 把「默认数据 + 本地阵容」的合并结果写回 localStorage
        this.saveNow();
      });
    },

    beforeUnmount() {
      window.removeEventListener('keydown', this.onKeydown);
      clearTimeout(this.saveTimer);
      clearTimeout(this.toastTimer);
      this.saveNow();
    },

    methods: {
      // ── 展示工具 ──────────────────────────────────────────────────────────
      costColor(cost) {
        return ENGINE.costColor(cost);
      },
      tierColor(style) {
        return ENGINE.tierColor(style);
      },
      styleLabel(style) {
        return ENGINE.styleLabel(style);
      },
      formatDate(value) {
        if (!value) return '—';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
        return date.toLocaleString('zh-CN', { hour12: false });
      },
      itemName(itemId) {
        return this.itemMap.get(itemId)?.name || '装备';
      },
      itemIcon(itemId) {
        return this.itemMap.get(itemId)?.icon || '';
      },
      unitAt(slot) {
        if (!this.comp) return null;
        return this.comp.units.find((u) => u.slot === slot) || null;
      },
      unitOfSlot(slot) {
        return this.unitAt(slot);
      },
      cellUnit(slot) {
        return this.unitAt(slot);
      },
      cellChamp(slot) {
        const unit = this.unitAt(slot);
        return unit ? this.champMap.get(unit.champId) || null : null;
      },
      unitTitle(slot) {
        const unit = this.unitAt(slot);
        if (!unit) return '';
        const champ = this.champMap.get(unit.champId);
        if (!champ) return '';
        const items = asArray(unit.items).map((id) => this.itemName(id));
        return `${champ.name} · ${unit.star}星\n${champ.traits.join(' / ')}${items.length ? `\n装备：${items.join('、')}` : ''}`;
      },
      emptyItemSlots(unit) {
        return [0, 1, 2].slice(asArray(unit.items).length);
      },
      traitTitle(trait) {
        const breakpoints = trait.tiers.map((t) => t.minUnits).join(' / ');
        let text = `${trait.name} · ${trait.count}人 · ${trait.active ? `${this.styleLabel(trait.style)}（${trait.tier.minUnits}人档）` : '未激活'}\n档位：${breakpoints}`;
        if (trait.next) text += ` · 下一档 ${trait.next.minUnits}人`;
        if (trait.desc) text += `\n${trait.desc.slice(0, 140)}`;
        return text;
      },

      // ── 路由 / 模式 ───────────────────────────────────────────────────────
      selectSeason(id) {
        this.activeSeasonId = id;
        this.view = 'home';
        this.activeCompId = null;
        this.editMode = false;
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.compSearch = '';
        this.champSearch = '';
        this.champCost = 0;
        this.champTrait = '';
        this.itemSearch = '';
        this.itemType = 'completed';
      },
      openComp(id) {
        this.activeCompId = id;
        this.view = 'detail';
        this.editMode = false;
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.sideTab = 'champs';
        this.$nextTick(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      },
      backHome() {
        this.view = 'home';
        this.activeCompId = null;
        this.editMode = false;
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.$nextTick(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      },
      toggleEdit() {
        this.editMode = !this.editMode;
        if (!this.editMode) {
          this.selectedSlot = null;
          this.moveFromSlot = null;
        }
        if (this.editMode) this.sideTab = 'champs';
      },

      // ── 阵容 CRUD ─────────────────────────────────────────────────────────
      uniqueCompName(base) {
        const names = new Set(this.season.comps.map((c) => c.name));
        if (!names.has(base)) return base;
        let n = 2;
        while (names.has(`${base} ${n}`)) n++;
        return `${base} ${n}`;
      },
      createComp() {
        if (!this.season) return;
        const now = new Date().toISOString();
        const comp = {
          id: uid('comp'),
          name: this.uniqueCompName('新阵容'),
          description: '',
          units: [],
          createdAt: now,
          updatedAt: now,
        };
        this.season.comps.unshift(comp);
        this.activeCompId = comp.id;
        this.view = 'detail';
        this.editMode = true;
        this.selectedSlot = null;
        this.sideTab = 'champs';
        this.showToast('已创建新阵容，先从右侧图鉴放置弈子吧', 'ok');
        this.$nextTick(() => {
          const input = this.$refs.nameInput;
          if (input) {
            input.focus();
            input.select();
          }
        });
      },
      duplicateComp(comp) {
        const copy = clone(comp);
        copy.id = uid('comp');
        copy.name = this.uniqueCompName(`${comp.name} 副本`);
        copy.createdAt = new Date().toISOString();
        copy.updatedAt = copy.createdAt;
        this.season.comps.unshift(copy);
        this.showToast(`已复制「${comp.name}」`, 'ok');
      },
      askDeleteComp(comp) {
        this.modal = {
          type: 'confirm',
          title: '删除阵容',
          message: `确定删除「${comp.name}」吗？此操作不可撤销。`,
          confirmText: '删除',
          action: 'deleteComp',
          payload: comp.id,
        };
      },
      deleteComp(id) {
        const index = this.season.comps.findIndex((c) => c.id === id);
        if (index < 0) return;
        const [removed] = this.season.comps.splice(index, 1);
        // 记录删除，避免下次合并 defaultData.js 时又把预设阵容加回来
        if (!Array.isArray(this.data.deletedCompIds)) this.data.deletedCompIds = [];
        if (!this.data.deletedCompIds.includes(id)) this.data.deletedCompIds.push(id);
        if (this.activeCompId === id) this.backHome();
        this.showToast(`已删除「${removed.name}」`, 'ok');
      },
      touchComp() {
        if (this.comp) this.comp.updatedAt = new Date().toISOString();
      },
      compMatches(comp, query) {
        if (!query) return true;
        if (`${comp.name} ${comp.description || ''}`.toLowerCase().includes(query)) return true;
        for (const unit of asArray(comp.units)) {
          const champ = this.champMap.get(unit.champId);
          if (!champ) continue;
          const hay = [champ.name, ...(champ.aliases || []), ...(champ.traits || [])]
            .join(' ')
            .toLowerCase();
          if (hay.includes(query)) return true;
        }
        return false;
      },

      // ── 棋盘交互 ──────────────────────────────────────────────────────────
      onCellClick(slot) {
        if (this.moveFromSlot !== null) {
          this.performMove(this.moveFromSlot, slot);
          return;
        }
        if (this.unitAt(slot)) {
          this.selectedSlot = slot;
          return;
        }
        if (this.editMode) {
          this.selectedSlot = slot;
        } else {
          this.selectedSlot = null;
        }
      },
      firstEmptySlot() {
        if (!this.comp) return null;
        const used = new Set(this.comp.units.map((u) => u.slot));
        const order = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 7, 8, 9, 10, 11, 12, 13, 0, 1, 2, 3, 4, 5, 6];
        for (const slot of order) if (!used.has(slot)) return slot;
        return null;
      },
      placeChampAt(champId, slot) {
        if (!this.editMode || !this.comp) return;
        const champ = this.champMap.get(champId);
        if (!champ) return;
        if (slot == null || slot < 0 || slot > 27) return;
        if (this.unitAt(slot)) {
          this.showToast('这个位置已经有弈子了', 'warn');
          return;
        }
        this.comp.units.push({ slot, champId, star: 1, items: [] });
        this.selectedSlot = slot;
        this.touchComp();
        this.scheduleSave();
      },
      pickChamp(champ) {
        if (!this.editMode) return;
        let slot = this.selectedSlot;
        if (slot == null || this.unitAt(slot)) slot = this.firstEmptySlot();
        if (slot == null) {
          this.showToast('棋盘已满，先移除一个弈子吧', 'warn');
          return;
        }
        this.placeChampAt(champ.id, slot);
      },
      equipItemToSlot(itemId, slot) {
        const unit = this.unitAt(slot);
        if (!unit) {
          this.showToast('请把装备拖到棋盘上的弈子上', 'warn');
          return;
        }
        this.equipToUnit(unit, itemId);
      },
      pickItem(item) {
        if (!this.editMode) return;
        if (!this.selectedUnit) {
          this.showToast('先点击棋盘上的弈子，再选择装备', 'warn');
          return;
        }
        this.equipToUnit(this.selectedUnit.unit, item.id);
      },
      scrollToPool() {
        if (typeof window === 'undefined' || window.innerWidth > 980) return;
        const el = this.$refs.sidePanel;
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      },
      openChampLibrary() {
        this.sideTab = 'champs';
        this.$nextTick(() => this.scrollToPool());
      },
      openItemLibrary() {
        this.sideTab = 'items';
        this.$nextTick(() => this.scrollToPool());
      },
      equipToUnit(unit, itemId) {
        const item = this.itemMap.get(itemId);
        const champ = this.champMap.get(unit.champId);
        if (!item || !champ) return;
        if (asArray(unit.items).length >= 3) {
          this.showToast('一个弈子最多装备 3 件装备', 'warn');
          return;
        }
        if (unit.items.includes(itemId)) {
          this.showToast('同一弈子不能重复装备同一件装备', 'warn');
          return;
        }
        unit.items.push(itemId);
        this.touchComp();
        this.scheduleSave();
        this.showToast(`已为 ${champ.name} 装备「${item.name}」`, 'ok');
      },
      unequip(slot, index) {
        if (!this.editMode) return;
        const unit = this.unitAt(slot);
        if (!unit) return;
        const [removed] = unit.items.splice(index, 1);
        this.touchComp();
        this.scheduleSave();
        if (removed) this.showToast(`已卸下「${this.itemName(removed)}」`, 'ok');
      },
      clearItems() {
        if (!this.editMode || !this.selectedUnit) return;
        if (!this.selectedUnit.unit.items.length) return;
        this.selectedUnit.unit.items = [];
        this.touchComp();
        this.scheduleSave();
        this.showToast('已清空该弈子的装备', 'ok');
      },
      removeUnit() {
        if (!this.editMode || !this.selectedUnit || !this.comp) return;
        const index = this.comp.units.indexOf(this.selectedUnit.unit);
        if (index >= 0) this.comp.units.splice(index, 1);
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.touchComp();
        this.scheduleSave();
        this.showToast('已移除弈子', 'ok');
      },
      changeStar(delta) {
        if (!this.editMode || !this.selectedUnit) return;
        const unit = this.selectedUnit.unit;
        unit.star = ((unit.star - 1 + delta + 3) % 3) + 1;
        this.touchComp();
        this.scheduleSave();
      },
      startMove() {
        if (!this.editMode || !this.selectedUnit) return;
        if (this.moveFromSlot !== null) {
          this.moveFromSlot = null;
          return;
        }
        this.moveFromSlot = this.selectedSlot;
        this.showToast('移动模式：点击目标格完成移动 / 交换', 'ok');
      },
      cancelMove() {
        this.moveFromSlot = null;
      },
      performMove(from, to) {
        this.moveFromSlot = null;
        if (!this.editMode || from == null || to == null || from === to) return;
        const fromUnit = this.unitAt(from);
        if (!fromUnit) return;
        const toUnit = this.unitAt(to);
        if (toUnit) toUnit.slot = from;
        fromUnit.slot = to;
        this.selectedSlot = to;
        this.touchComp();
        this.scheduleSave();
      },

      // ── 拖拽 ──────────────────────────────────────────────────────────────
      onCellDragOver(slot) {
        if (this.editMode) this.dragOverSlot = slot;
      },
      onCellDragLeave(slot) {
        if (this.dragOverSlot === slot) this.dragOverSlot = null;
      },
      onUnitDragStart(event, slot) {
        if (!this.editMode) {
          event.preventDefault();
          return;
        }
        this.draggingSlot = slot;
        try {
          event.dataTransfer.setData('text/plain', `unit:${slot}`);
          event.dataTransfer.effectAllowed = 'move';
        } catch (err) {
          /* ignore */
        }
      },
      onUnitDragEnd() {
        this.draggingSlot = null;
        this.dragOverSlot = null;
      },
      onChampDragStart(event, champ) {
        if (!this.editMode) {
          event.preventDefault();
          return;
        }
        try {
          event.dataTransfer.setData('text/plain', `champ:${champ.id}`);
          event.dataTransfer.effectAllowed = 'copy';
        } catch (err) {
          /* ignore */
        }
      },
      onItemDragStart(event, item) {
        if (!this.editMode) {
          event.preventDefault();
          return;
        }
        try {
          event.dataTransfer.setData('text/plain', `item:${item.id}`);
          event.dataTransfer.effectAllowed = 'copy';
        } catch (err) {
          /* ignore */
        }
      },
      onCellDrop(event, slot) {
        event.preventDefault();
        const raw = event.dataTransfer.getData('text/plain') || event.dataTransfer.getData('text');
        this.draggingSlot = null;
        this.dragOverSlot = null;
        if (!raw || !this.editMode) return;
        const separator = raw.indexOf(':');
        const kind = separator >= 0 ? raw.slice(0, separator) : raw;
        const value = separator >= 0 ? raw.slice(separator + 1) : '';
        if (kind === 'champ') this.placeChampAt(value, slot);
        else if (kind === 'item') this.equipItemToSlot(value, slot);
        else if (kind === 'unit') this.performMove(Number(value), slot);
      },

      // ── 持久化 ────────────────────────────────────────────────────────────
      scheduleSave() {
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.saveNow(), 200);
      },
      saveNow() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        } catch (err) {
          console.warn('[JCC] 本地保存失败：', err);
          this.showToast('本地保存失败，请用「导出 JSON」备份', 'error');
        }
      },

      // ── Toast / 弹窗 ──────────────────────────────────────────────────────
      showToast(text, type = 'ok') {
        clearTimeout(this.toastTimer);
        this.toast = { text, type };
        this.toastTimer = setTimeout(() => {
          this.toast = null;
        }, 2800);
      },
      openManage(tab = 'export') {
        this.modal = { type: 'manage' };
        this.manageTab = tab;
        this.showExportText = false;
        if (tab === 'season') this.resetSeasonForm();
      },
      openSeasonModal() {
        this.openManage('season');
      },
      closeModal() {
        this.modal = null;
        this.showExportText = false;
      },
      resetSeasonForm() {
        this.seasonForm = { name: '', tag: '', json: '' };
      },
      onKeydown(event) {
        if (event.key !== 'Escape') return;
        if (this.modal) {
          this.closeModal();
          return;
        }
        if (this.moveFromSlot !== null) {
          this.moveFromSlot = null;
          return;
        }
        if (this.selectedSlot !== null) this.selectedSlot = null;
      },
      runConfirm() {
        if (!this.modal || this.modal.type !== 'confirm') return;
        const { action, payload } = this.modal;
        this.closeModal();
        if (action === 'deleteComp') this.deleteComp(payload);
        else if (action === 'reset') this.resetDefault();
        else if (action === 'replaceImport') this.doReplaceImport(payload);
      },
      askReset() {
        this.modal = {
          type: 'confirm',
          title: '重置为默认数据',
          message: '将丢弃浏览器中的全部阵容与自定义赛季，恢复为 data/defaultData.js 的初始内容。建议先导出备份。',
          confirmText: '确认重置',
          action: 'reset',
          payload: null,
        };
      },

      // ── 导出 / 导入 ───────────────────────────────────────────────────────
      downloadFile(filename, content, mime) {
        const blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      },
      dateStamp() {
        const d = new Date();
        const p = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
      },
      exportJson() {
        const text = JSON.stringify(this.data, null, 2);
        this.downloadFile(`jcc-comps-${this.dateStamp()}.json`, text, 'application/json;charset=utf-8');
        this.showToast('已导出全量 JSON', 'ok');
      },
      downloadJson() {
        this.exportJson();
      },
      downloadDefaultJs() {
        const header = `/* 金铲铲 · 阵容工坊 — 从浏览器导出的数据\n * 导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}\n * 可直接覆盖仓库中的 data/defaultData.js\n */\n`;
        const text = `${header}window.DEFAULT_DATA = ${JSON.stringify(this.data, null, 2)};\n`;
        this.downloadFile('defaultData.js', text, 'text/javascript;charset=utf-8');
        this.showToast('已导出 defaultData.js', 'ok');
      },
      loadExportText() {
        this.exportText = JSON.stringify(this.data, null, 2);
        this.showExportText = true;
      },
      fallbackCopy(text) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          if (ok) {
            this.showToast('已复制到剪贴板', 'ok');
            return;
          }
        } catch (err) {
          /* ignore */
        }
        this.exportText = text;
        this.showExportText = true;
        this.showToast('自动复制失败，请从文本框中手动复制', 'warn');
      },
      copyCurrentJson() {
        const text = JSON.stringify(this.data, null, 2);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text)
            .then(() => this.showToast('已复制到剪贴板', 'ok'))
            .catch(() => this.fallbackCopy(text));
        } else {
          this.fallbackCopy(text);
        }
      },
      triggerImport() {
        this.$refs.fileInput?.click();
      },
      onFilePicked(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          this.importText = String(reader.result || '');
          this.modal = { type: 'manage' };
          this.manageTab = 'import';
          this.showExportText = false;
          this.showToast('文件已读取，请选择追加或替换', 'ok');
        };
        reader.onerror = () => this.showToast('读取文件失败', 'error');
        reader.readAsText(file, 'utf-8');
        event.target.value = '';
      },
      parsePayload(text) {
        let raw = String(text || '').replace(/^﻿/, '').trim();
        if (!raw) throw new Error('内容为空');
        try {
          return JSON.parse(raw);
        } catch (err) {
          /* 继续尝试从 window.DEFAULT_DATA = {...}; 中提取 */
        }
        const firstObj = raw.indexOf('{');
        const firstArr = raw.indexOf('[');
        let start = -1;
        let end = -1;
        if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
          start = firstObj;
          end = raw.lastIndexOf('}');
        } else if (firstArr >= 0) {
          start = firstArr;
          end = raw.lastIndexOf(']');
        }
        if (start < 0 || end <= start) throw new Error('没有找到 JSON 对象');
        try {
          return JSON.parse(raw.slice(start, end + 1));
        } catch (err) {
          throw new Error('JSON 格式不正确');
        }
      },
      normalizeImportedSeasons(payload) {
        let list = null;
        if (Array.isArray(payload)) {
          list = payload;
        } else if (payload && Array.isArray(payload.seasons)) {
          list = payload.seasons;
        } else if (payload && payload.data && Array.isArray(payload.data.seasons)) {
          list = payload.data.seasons;
        } else if (payload && payload.DEFAULT_DATA && Array.isArray(payload.DEFAULT_DATA.seasons)) {
          list = payload.DEFAULT_DATA.seasons;
        } else if (payload && (Array.isArray(payload.champions) || Array.isArray(payload.traits))) {
          list = [payload];
        }
        if (!list || !list.length) {
          throw new Error('未找到 seasons / champions 字段');
        }
        const normalized = normalizeData({ seasons: list });
        if (!normalized || !normalized.seasons.length) {
          throw new Error('赛季数据为空');
        }
        return normalized.seasons;
      },
      applyImport(mode) {
        let seasons;
        try {
          const payload = this.parsePayload(this.importText);
          seasons = this.normalizeImportedSeasons(payload);
        } catch (err) {
          this.showToast(`导入失败：${err.message}`, 'error');
          return;
        }
        if (mode === 'replace') {
          this.modal = {
            type: 'confirm',
            title: '替换全部数据',
            message: `即将用导入的 ${seasons.length} 个赛季替换当前全部赛季与阵容。建议先导出备份。`,
            confirmText: '替换',
            action: 'replaceImport',
            payload: seasons,
          };
        } else {
          this.appendSeasons(seasons);
        }
      },
      appendSeasons(seasons, closeAfter = true) {
        if (!seasons || !seasons.length) {
          this.showToast('没有可添加的赛季', 'warn');
          return;
        }
        const existingIds = new Set(this.data.seasons.map((s) => s.id));
        const added = [];
        for (const season of seasons) {
          const copy = clone(season);
          if (existingIds.has(copy.id)) {
            copy.id = uid('season');
            copy.name = `${copy.name}（导入）`;
          }
          existingIds.add(copy.id);
          this.data.seasons.push(copy);
          added.push(copy);
        }
        if (!added.length) return;
        this.activeSeasonId = added[0].id;
        this.view = 'home';
        this.activeCompId = null;
        this.editMode = false;
        this.selectedSlot = null;
        if (closeAfter) this.closeModal();
        this.importText = '';
        this.saveNow();
        this.showToast(`已添加 ${added.length} 个赛季`, 'ok');
      },
      doReplaceImport(seasons) {
        if (!seasons || !seasons.length) return;
        this.data.seasons = seasons;
        this.data.defaultSeasonId = seasons[0].id;
        this.data.generatedAt = new Date().toISOString();
        this.data.deletedCompIds = [];
        this.activeSeasonId = seasons[0].id;
        this.view = 'home';
        this.activeCompId = null;
        this.editMode = false;
        this.selectedSlot = null;
        this.closeModal();
        this.importText = '';
        this.saveNow();
        this.showToast(`已替换为 ${seasons.length} 个赛季`, 'ok');
      },
      saveSeason() {
        const json = this.seasonForm.json.trim();
        let seasons;
        if (json) {
          try {
            const payload = this.parsePayload(json);
            seasons = this.normalizeImportedSeasons(payload);
          } catch (err) {
            this.showToast(`赛季 JSON 无法解析：${err.message}`, 'error');
            return;
          }
        } else {
          const name = this.seasonForm.name.trim() || '自定义赛季';
          const tag = this.seasonForm.tag.trim() || 'S?';
          const normalized = normalizeData({
            seasons: [{
              id: uid('season'),
              tag,
              name,
              subtitle: '自定义图鉴',
              champions: [],
              traits: [],
              items: [],
              comps: [],
            }],
          });
          seasons = normalized ? normalized.seasons : [];
        }
        if (!seasons || !seasons.length) {
          this.showToast('没有可添加的赛季', 'warn');
          return;
        }
        this.appendSeasons(seasons);
        this.resetSeasonForm();
      },
      resetDefault() {
        if (!window.DEFAULT_DATA) {
          this.showToast('默认数据文件未加载', 'error');
          return;
        }
        const def = normalizeData(clone(window.DEFAULT_DATA));
        if (!def) {
          this.showToast('默认数据格式异常', 'error');
          return;
        }
        this.data = def;
        this.activeSeasonId = def.defaultSeasonId || def.seasons[0].id;
        this.view = 'home';
        this.activeCompId = null;
        this.editMode = false;
        this.selectedSlot = null;
        this.closeModal();
        this.saveNow();
        this.showToast('已重置为默认数据', 'ok');
      },
    },
  });

  // ── 防裂图组件 ────────────────────────────────────────────────────────────
  app.component('smart-img', {
    props: {
      src: { type: String, default: '' },
      name: { type: String, default: '' },
      kind: { type: String, default: 'champ' },
      cost: { type: [Number, String], default: 1 },
      alt: { type: String, default: '' },
    },
    data() {
      return { failed: false };
    },
    watch: {
      src() {
        this.failed = false;
      },
    },
    computed: {
      showImg() {
        return Boolean(this.src) && !this.failed;
      },
      short() {
        const clean = String(this.name || '?').replace(/[\s（(].*$/, '').trim();
        return clean.slice(0, 2) || '?';
      },
      palette() {
        return ENGINE.costColor(this.cost);
      },
    },
    template: `
      <span class="smart-img" :class="'smart-' + kind">
        <img
          v-if="showImg"
          :src="src"
          :alt="alt || name"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          @error="failed = true"
        >
        <svg v-else class="smart-fallback" viewBox="0 0 64 64" role="img" :aria-label="name || '图标'">
          <polygon
            v-if="kind !== 'item'"
            points="32,3 60,19 60,45 32,61 4,45 4,19"
            :fill="palette"
            fill-opacity="0.20"
            :stroke="palette"
            stroke-width="2.4"
          />
          <rect
            v-else
            x="8" y="8" width="48" height="48" rx="13"
            :fill="palette" fill-opacity="0.20"
            :stroke="palette" stroke-width="2.4"
          />
          <text
            x="32" y="41"
            text-anchor="middle"
            font-size="21"
            font-weight="700"
            :fill="palette"
            font-family="'PingFang SC','Microsoft YaHei',sans-serif"
          >{{ short }}</text>
        </svg>
      </span>
    `,
  });

  app.config.errorHandler = (err, instance, info) => {
    console.error('[JCC]', err, info);
    if (window.__JCC_APP__ && window.__JCC_APP__.showToast) {
      window.__JCC_APP__.showToast(`页面出现错误：${err.message}`, 'error');
    }
  };

  const vm = app.mount('#app');
  window.__JCC_APP__ = vm;
})();
