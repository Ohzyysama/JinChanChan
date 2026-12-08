/* 金铲铲 · 阵容工坊
 * 原生 Vue 3（CDN 全局构建）+ localStorage，无构建步骤。
 */
(function () {
  'use strict';

  const ENGINE = window.TraitEngine;
  const USER_KEY = 'jcc_user_comps_v1';
  const LEGACY_KEY = 'jcc-comp-workshop-v1';
  const ACTIVE_KEY = 'jcc-comp-workshop-active-season-v1';
  const GITHUB_KEY = 'jcc_github_sync_v1';
  let BASE_DATA = null;

  function defaultGithubSettings() {
    let owner = 'Ohzyysama';
    let repo = 'JinChanChan';
    try {
      const host = String(location.hostname || '');
      const parts = String(location.pathname || '').split('/').filter(Boolean);
      if (host.endsWith('.github.io')) {
        owner = host.slice(0, -'.github.io'.length) || owner;
        repo = parts[0] || repo;
      }
    } catch (err) {
      /* ignore */
    }
    return {
      owner,
      repo,
      branch: 'main',
      path: 'data/user_comps.json',
      token: '',
      autoPull: true,
    };
  }

  function safeGetItem(key) {
    try {
      return { ok: true, value: localStorage.getItem(key) };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  function safeSetItem(key, value) {
    try {
      localStorage.setItem(key, value);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  function safeRemoveItem(key) {
    try {
      localStorage.removeItem(key);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  function detectStorage() {
    const probe = safeSetItem('__jcc_storage_probe__', '1');
    if (probe.ok) safeRemoveItem('__jcc_storage_probe__');
    return probe;
  }

  function storageErrorMessage(err) {
    const name = err && err.name ? err.name : '';
    const message = err && err.message ? err.message : String(err || '未知错误');
    if (/QuotaExceeded|quota/i.test(name + ' ' + message)) {
      return '浏览器本地存储空间不足（或达到 5MB 上限）。请导出备份，或清理该站点数据；也可以使用 GitHub 云同步。';
    }
    if (/SecurityError|denied|blocked|insecure/i.test(name + ' ' + message)) {
      return '浏览器禁止了 localStorage（常见于无痕模式、file:// 或隐私设置）。当前修改只保存在内存中，请导出备份或使用 GitHub 云同步。';
    }
    return `本地保存失败：${message}`;
  }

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

  function normalizeSummon(raw, seasonId, index, usedIds) {
    if (!raw) return null;
    const source = typeof raw === 'string' ? { name: raw } : raw;
    const name = String(source.name || '').trim();
    if (!name) return null;
    let id = String(source.id || `${seasonId}-summon-${index + 1}`);
    let suffix = 2;
    const base = id;
    while (usedIds.has(id)) id = `${base}-${suffix++}`;
    usedIds.add(id);
    const officialName = String(source.officialName || source.title || '').trim();
    return {
      id,
      name,
      officialName,
      cost: clampInt(source.cost, 0, 7, 0),
      sourceTrait: String(source.sourceTrait || '').trim(),
      hint: String(source.hint || source.sourceTrait || '').trim(),
      avatar: String(source.avatar || source.icon || ''),
      aliases: uniqueStrings([name, officialName, ...asArray(source.aliases)]),
      desc: String(source.desc || ''),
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
      // 允许同一个弈子携带多件相同装备（例如 3 把无尽之刃）
      const items = asArray(rawUnit.items)
        .map((item) => (item && typeof item === 'object' ? item.id : item))
        .map((itemId) => String(itemId || ''))
        .filter((itemId) => context.itemIds.has(itemId))
        .slice(0, 3);
      units.push({
        slot,
        champId,
        star: clampInt(rawUnit.star, 1, 3, 1),
        items,
      });
    }
    units.sort((a, b) => a.slot - b.slot);

    // 召唤物也占用棋盘格；旧版字符串数组会自动放到空闲格
    const summons = [];
    const usedSummonIds = new Set();
    for (const rawSummon of asArray(source.summons)) {
      const summonId = String(rawSummon && typeof rawSummon === 'object' ? rawSummon.id : rawSummon || '');
      if (!context.summonIds.has(summonId) || usedSummonIds.has(summonId)) continue;
      usedSummonIds.add(summonId);
      let slot = rawSummon && typeof rawSummon === 'object' ? Number(rawSummon.slot) : NaN;
      if (!Number.isInteger(slot) || slot < 0 || slot > 27 || usedSlots.has(slot)) {
        slot = -1;
        for (let s = 0; s < 28; s++) {
          if (!usedSlots.has(s)) {
            slot = s;
            break;
          }
        }
      }
      if (slot >= 0) usedSlots.add(slot);
      summons.push({ id: summonId, slot: slot >= 0 ? slot : null });
    }

    return {
      id,
      name: String(source.name || '未命名阵容').trim() || '未命名阵容',
      description: String(source.description || ''),
      units,
      summons,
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

    const usedSummonIds = new Set();
    const summons = asArray(raw.summons)
      .map((summon, i) => normalizeSummon(summon, id, i, usedSummonIds))
      .filter(Boolean);

    const context = {
      champIds: new Set(champions.map((c) => c.id)),
      itemIds: new Set(items.map((i) => i.id)),
      summonIds: new Set(summons.map((s) => s.id)),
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
      summons,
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
      summons: [],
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

  // ── 用户数据存储：只存阵容 / 自定义赛季，不存基础图鉴 ────────────────────
  function emptyUserStore() {
    return {
      format: 'jcc-user-data',
      version: 2,
      updatedAt: '',
      lastEditAt: '',
      deletedCompIds: [],
      seasonComps: {},
      customSeasons: [],
    };
  }

  function compCore(comp) {
    return {
      name: comp.name,
      description: comp.description,
      units: asArray(comp.units)
        .map((unit) => ({
          slot: unit.slot,
          champId: unit.champId,
          star: unit.star,
          items: asArray(unit.items),
        }))
        .sort((a, b) => a.slot - b.slot),
      summons: asArray(comp.summons),
    };
  }

  function sameComp(a, b) {
    return JSON.stringify(compCore(a)) === JSON.stringify(compCore(b));
  }

  function maxCompUpdatedAt(data) {
    let max = '';
    for (const season of asArray(data && data.seasons)) {
      for (const comp of asArray(season.comps)) {
        if (comp.updatedAt && comp.updatedAt > max) max = comp.updatedAt;
      }
    }
    return max;
  }

  /**
   * 生成「用户数据包」：
   * - 基础赛季只保存与 data/defaultData.js 不同的阵容（用户新增 / 改过的）；
   * - 用户自定义赛季保存完整图鉴 + 阵容；
   * - 基础图鉴（弈子/羁绊/装备）永远不进入 localStorage。
   */
  function buildUserStore(data, baseData, lastEditAt) {
    const safeBase = baseData || BASE_DATA || normalizeData({ seasons: [] });
    const baseById = new Map(safeBase.seasons.map((season) => [season.id, season]));
    const baseCompIds = new Set();
    for (const base of safeBase.seasons) {
      for (const comp of base.comps) baseCompIds.add(comp.id);
    }

    const deleted = new Set(asArray(data && data.deletedCompIds).filter((id) => baseCompIds.has(id)));
    const seasonComps = {};
    const customSeasons = [];

    for (const season of asArray(data && data.seasons)) {
      const base = baseById.get(season.id);
      if (!base) {
        customSeasons.push(clone(season));
        continue;
      }
      const baseComps = new Map(base.comps.map((comp) => [comp.id, comp]));
      const currentIds = new Set();
      const userComps = [];
      for (const comp of asArray(season.comps)) {
        currentIds.add(comp.id);
        const baseComp = baseComps.get(comp.id);
        if (!baseComp || !sameComp(comp, baseComp)) userComps.push(clone(comp));
      }
      for (const baseComp of base.comps) {
        if (currentIds.has(baseComp.id)) deleted.delete(baseComp.id);
        else deleted.add(baseComp.id);
      }
      if (userComps.length) seasonComps[season.id] = userComps;
    }

    return {
      format: 'jcc-user-data',
      version: 2,
      updatedAt: new Date().toISOString(),
      lastEditAt: String(lastEditAt || maxCompUpdatedAt(data) || ''),
      deletedCompIds: [...deleted],
      seasonComps,
      customSeasons,
    };
  }

  function normalizeUserStore(raw) {
    if (!raw || typeof raw !== 'object') return emptyUserStore();
    if (Array.isArray(raw.seasons)) {
      const full = normalizeData(raw);
      return full ? buildUserStore(full, BASE_DATA) : emptyUserStore();
    }
    const seasonComps = {};
    for (const [seasonId, comps] of Object.entries(raw.seasonComps || {})) {
      if (Array.isArray(comps)) seasonComps[seasonId] = comps;
    }
    return {
      format: 'jcc-user-data',
      version: 2,
      updatedAt: String(raw.updatedAt || ''),
      lastEditAt: String(raw.lastEditAt || raw.updatedAt || ''),
      deletedCompIds: uniqueStrings(raw.deletedCompIds),
      seasonComps,
      customSeasons: Array.isArray(raw.customSeasons) ? raw.customSeasons : [],
    };
  }

  function hydrateDataFromStore(baseData, store) {
    const base = baseData || BASE_DATA;
    const deleted = new Set(asArray(store && store.deletedCompIds));
    const baseIds = new Set(base.seasons.map((season) => season.id));
    const userCompsBySeason = new Map();
    const addUserComps = (seasonId, comps) => {
      if (!Array.isArray(comps) || !comps.length) return;
      if (!userCompsBySeason.has(seasonId)) userCompsBySeason.set(seasonId, []);
      userCompsBySeason.get(seasonId).push(...comps);
    };

    for (const [seasonId, comps] of Object.entries((store && store.seasonComps) || {})) {
      addUserComps(seasonId, comps);
    }

    const customById = new Map();
    for (const custom of asArray(store && store.customSeasons)) {
      if (!custom || !custom.id) continue;
      if (baseIds.has(custom.id)) {
        // 用户自定义赛季后来成为官方基础赛季：保留其阵容，图鉴使用官方版本
        addUserComps(custom.id, custom.comps);
      } else {
        customById.set(custom.id, custom);
      }
    }

    const seasons = base.seasons.map((baseSeason) => {
      const map = new Map();
      for (const comp of baseSeason.comps) {
        if (!deleted.has(comp.id)) map.set(comp.id, comp);
      }
      for (const comp of userCompsBySeason.get(baseSeason.id) || []) {
        map.set(comp.id, comp);
      }
      return { ...baseSeason, comps: [...map.values()] };
    });
    for (const custom of customById.values()) seasons.push(custom);

    return normalizeData({
      ...base,
      deletedCompIds: [...deleted],
      seasons,
    }) || base;
  }

  function readUserStore() {
    const probe = detectStorage();
    const canWrite = probe.ok;
    const writeNotice = canWrite ? '' : storageErrorMessage(probe.error);
    let problem = writeNotice;
    let noticeType = canWrite ? '' : 'environment';

    const newRead = safeGetItem(USER_KEY);
    if (newRead.ok && newRead.value) {
      try {
        const store = normalizeUserStore(JSON.parse(newRead.value));
        if (canWrite) safeRemoveItem(LEGACY_KEY);
        return {
          store,
          storageAvailable: canWrite,
          notice: writeNotice,
          noticeType,
          migrated: false,
        };
      } catch (err) {
        console.warn('[JCC] 新存储格式解析失败，将尝试旧存档：', err);
        problem = '本地阵容存档解析失败，已使用默认数据（旧存档未删除，仍可手动备份）。';
        noticeType = 'corrupt';
      }
    }

    const legacyRead = safeGetItem(LEGACY_KEY);
    if (legacyRead.ok && legacyRead.value) {
      try {
        const legacyData = normalizeData(JSON.parse(legacyRead.value));
        if (legacyData && legacyData.seasons.length) {
          const store = buildUserStore(legacyData, BASE_DATA);
          let saved = false;
          if (canWrite) {
            const write = safeSetItem(USER_KEY, JSON.stringify(store));
            saved = write.ok;
            if (write.ok) {
              safeRemoveItem(LEGACY_KEY);
              problem = '';
              noticeType = '';
            } else {
              problem = storageErrorMessage(write.error);
              noticeType = 'environment';
            }
          }
          return {
            store,
            storageAvailable: canWrite && saved,
            notice: problem,
            noticeType,
            migrated: true,
          };
        }
      } catch (err) {
        console.warn('[JCC] 旧存档迁移失败：', err);
        if (!problem) {
          problem = '旧阵容存档解析失败，已使用默认数据（旧存档未删除，仍可手动备份）。';
          noticeType = 'corrupt';
        }
      }
    }

    return {
      store: emptyUserStore(),
      storageAvailable: canWrite,
      notice: problem,
      noticeType,
      migrated: false,
    };
  }

  function hasUserContent(store) {
    if (!store) return false;
    if (asArray(store.customSeasons).length) return true;
    return Object.values(store.seasonComps || {}).some((comps) => Array.isArray(comps) && comps.length > 0);
  }

  function countUserComps(store) {
    let count = 0;
    for (const comps of Object.values((store && store.seasonComps) || {})) {
      count += asArray(comps).length;
    }
    for (const season of asArray(store && store.customSeasons)) {
      count += asArray(season.comps).length;
    }
    return count;
  }

  function mergeUserStores(local, remote, preferRemote = true) {
    const base = preferRemote ? local : remote;
    const overlay = preferRemote ? remote : local;
    // 自动拉取（preferRemote=false）时，本地删除的预设阵容不会被云端重新加回来
    const blocked = preferRemote ? new Set() : new Set(asArray(local && local.deletedCompIds));
    const seasonComps = {};
    const seasonIds = new Set([
      ...Object.keys((local && local.seasonComps) || {}),
      ...Object.keys((remote && remote.seasonComps) || {}),
    ]);
    for (const seasonId of seasonIds) {
      const map = new Map();
      for (const comp of asArray(base && base.seasonComps && base.seasonComps[seasonId])) {
        if (blocked.has(comp.id)) continue;
        map.set(comp.id, comp);
      }
      for (const comp of asArray(overlay && overlay.seasonComps && overlay.seasonComps[seasonId])) {
        map.set(comp.id, comp);
      }
      if (map.size) seasonComps[seasonId] = [...map.values()];
    }

    const customById = new Map();
    for (const season of asArray(base && base.customSeasons)) {
      if (season && season.id) customById.set(season.id, season);
    }
    for (const season of asArray(overlay && overlay.customSeasons)) {
      if (season && season.id) customById.set(season.id, season);
    }

    const lastEditAt = [local && local.lastEditAt, remote && remote.lastEditAt, remote && remote.updatedAt]
      .filter(Boolean)
      .sort()
      .pop() || '';

    return {
      format: 'jcc-user-data',
      version: 2,
      updatedAt: new Date().toISOString(),
      lastEditAt,
      deletedCompIds: preferRemote
        ? uniqueStrings([
          ...asArray(local && local.deletedCompIds),
          ...asArray(remote && remote.deletedCompIds),
        ])
        : uniqueStrings(asArray(local && local.deletedCompIds)),
      seasonComps,
      customSeasons: [...customById.values()],
    };
  }

  function loadGithubSettings() {
    const defaults = defaultGithubSettings();
    const read = safeGetItem(GITHUB_KEY);
    if (read.ok && read.value) {
      try {
        const parsed = JSON.parse(read.value);
        return {
          ...defaults,
          ...parsed,
          autoPull: parsed.autoPull !== false,
        };
      } catch (err) {
        /* ignore */
      }
    }
    return defaults;
  }

  function loadInitialData() {
    BASE_DATA = normalizeData(window.DEFAULT_DATA) || normalizeData({ seasons: [] });
    const result = readUserStore();
    const data = hydrateDataFromStore(BASE_DATA, result.store);
    const activeRead = safeGetItem(ACTIVE_KEY);
    let active = activeRead.ok ? activeRead.value || '' : '';
    if (!data.seasons.some((s) => s.id === active)) active = data.defaultSeasonId;
    if (!data.seasons.some((s) => s.id === active)) active = data.seasons[0].id;
    return {
      data,
      active,
      store: result.store,
      storageAvailable: result.storageAvailable,
      storageNotice: result.notice || '',
      storageNoticeType: result.noticeType || '',
      migrated: result.migrated,
      lastEditAt: result.store.lastEditAt || '',
      initialStoreUpdatedAt: result.store.updatedAt || '',
    };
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
      const githubSettings = loadGithubSettings();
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
        draggingSummonSlot: null,
        dragOverSlot: null,
        toast: null,
        toastTimer: null,
        saveTimer: null,
        saveStatus: loaded.storageAvailable ? 'idle' : 'unavailable',
        saveError: '',
        lastSavedAt: '',
        lastEditAt: loaded.lastEditAt || '',
        initialStoreUpdatedAt: loaded.initialStoreUpdatedAt || '',
        storageAvailable: loaded.storageAvailable,
        storageNotice: loaded.storageNotice || '',
        storageNoticeType: loaded.storageNoticeType || (loaded.storageNotice ? 'environment' : ''),
        storageMigrated: Boolean(loaded.migrated),
        githubSettings,
        githubForm: { ...githubSettings },
        githubShowToken: false,
        githubBusy: false,
        githubMessage: '',
        githubMessageType: '',
        autoPullStatus: '',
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
      summonMap() {
        return new Map(asArray(this.season.summons).map((s) => [s.id, s]));
      },
      summonGroups() {
        const groups = new Map();
        for (const summon of asArray(this.season.summons)) {
          const trait = summon.sourceTrait || '其他';
          if (!groups.has(trait)) groups.set(trait, []);
          groups.get(trait).push(summon);
        }
        return [...groups.entries()].map(([trait, items]) => ({ trait, items }));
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
          const summons = asArray(comp.summons)
            .map((entry) => {
              if (!entry) return null;
              const summonId = typeof entry === 'object' ? entry.id : entry;
              const summon = this.summonMap.get(summonId);
              return summon ? { ...summon, slot: typeof entry === 'object' ? entry.slot : null } : null;
            })
            .filter(Boolean);
          result.push({
            comp,
            units,
            traits,
            summons,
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
      selectedSummon() {
        if (!this.comp || this.selectedSlot == null) return null;
        const entry = this.summonEntryAt(this.selectedSlot);
        if (!entry) return null;
        const summon = this.summonMap.get(entry.id);
        return summon ? { entry, summon, slot: this.selectedSlot } : null;
      },
      selectedEmpty() {
        return this.selectedSlot != null && !this.selectedUnit && !this.selectedSummon;
      },
      placedSummonCount() {
        return asArray(this.comp && this.comp.summons).filter((entry) => entry && entry.slot != null).length;
      },
      seasonCompCount() {
        return this.season.comps.length;
      },
      saveStatusText() {
        if (this.saveStatus === 'saved') return '✓ 已自动保存';
        if (this.saveStatus === 'saving') return '保存中…';
        if (this.saveStatus === 'error') return '⚠ 保存失败';
        if (this.saveStatus === 'unavailable') return '⚠ 仅内存';
        return '✓ 已就绪';
      },
      saveStatusTitle() {
        if (this.saveStatus === 'saved') return `最近保存：${this.formatDate(this.lastSavedAt)}`;
        if (this.saveStatus === 'saving') return '正在写入浏览器 localStorage…';
        if (this.saveStatus === 'error') return this.saveError || '保存失败';
        if (this.saveStatus === 'unavailable') return this.storageNotice || '浏览器禁止 localStorage，修改只保存在当前页面。';
        return '修改会自动保存到本地';
      },
      storageBannerTitle() {
        if (this.storageNoticeType === 'environment') return '本地存储不可用';
        if (this.storageNoticeType === 'corrupt') return '本地存档异常';
        return '自动保存失败';
      },
      githubConfigured() {
        return Boolean(this.githubSettings.owner && this.githubSettings.repo && this.githubSettings.path);
      },
    },

    watch: {
      data: {
        deep: true,
        handler() {
          this.lastEditAt = new Date().toISOString();
          this.scheduleSave(30);
        },
      },
      activeSeasonId(value) {
        safeSetItem(ACTIVE_KEY, value);
      },
    },

    mounted() {
      window.addEventListener('keydown', this.onKeydown);
      window.addEventListener('beforeunload', this.flushSave);
      window.addEventListener('pagehide', this.flushSave);
      window.addEventListener('storage', this.onStorageEvent);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.$nextTick(() => {
        const boot = document.getElementById('boot-message');
        if (boot) boot.style.display = 'none';
        this.bootHidden = true;
        window.__JCC_READY__ = true;
        // 初始写入只保存「用户阵容 / 自定义赛季」，不会把基础图鉴塞进 localStorage
        this.saveNow();
        if (this.storageMigrated) {
          this.showToast('已把旧存档迁移到轻量用户数据存储', 'ok');
        }
        // 公共仓库的 data/user_comps.json 自动拉取（默认开启，可在云同步设置关闭）
        this.$nextTick(() => this.autoPullCloud());
      });
    },

    beforeUnmount() {
      window.removeEventListener('keydown', this.onKeydown);
      window.removeEventListener('beforeunload', this.flushSave);
      window.removeEventListener('pagehide', this.flushSave);
      window.removeEventListener('storage', this.onStorageEvent);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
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
        this.lastEditAt = now;
        this.saveNow();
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
        this.lastEditAt = copy.createdAt;
        this.saveNow();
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
        this.lastEditAt = new Date().toISOString();
        this.saveNow();
        this.showToast(`已删除「${removed.name}」`, 'ok');
      },
      touchComp() {
        if (this.comp) this.comp.updatedAt = new Date().toISOString();
        this.lastEditAt = new Date().toISOString();
        this.saveNow();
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
        for (const entry of asArray(comp.summons)) {
          const summon = this.summonMap.get(entry && typeof entry === 'object' ? entry.id : entry);
          if (!summon) continue;
          const hay = [summon.name, summon.officialName, summon.sourceTrait, summon.hint, ...(summon.aliases || [])]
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
        if (this.unitAt(slot) || this.summonEntryAt(slot)) {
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
        for (const entry of asArray(this.comp.summons)) {
          if (entry && entry.slot != null) used.add(entry.slot);
        }
        const order = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 7, 8, 9, 10, 11, 12, 13, 0, 1, 2, 3, 4, 5, 6];
        for (const slot of order) if (!used.has(slot)) return slot;
        return null;
      },
      placeChampAt(champId, slot) {
        if (!this.editMode || !this.comp) return;
        const champ = this.champMap.get(champId);
        if (!champ) return;
        if (slot == null || slot < 0 || slot > 27) return;
        if (this.unitAt(slot) || this.summonEntryAt(slot)) {
          this.showToast('这个位置已经有单位了', 'warn');
          return;
        }
        this.comp.units.push({ slot, champId, star: 1, items: [] });
        this.selectedSlot = slot;
        this.touchComp();
        this.saveNow();
      },
      pickChamp(champ) {
        if (!this.editMode) return;
        let slot = this.selectedSlot;
        if (slot == null || this.unitAt(slot) || this.summonEntryAt(slot)) slot = this.firstEmptySlot();
        if (slot == null) {
          this.showToast('棋盘已满，先移除一个单位吧', 'warn');
          return;
        }
        this.placeChampAt(champ.id, slot);
      },
      summonEntry(summonId) {
        if (!this.comp) return null;
        return asArray(this.comp.summons).find((entry) => entry && entry.id === summonId) || null;
      },
      summonEntryAt(slot) {
        if (!this.comp) return null;
        return asArray(this.comp.summons).find((entry) => entry && entry.slot === slot) || null;
      },
      cellSummon(slot) {
        const entry = this.summonEntryAt(slot);
        return entry ? this.summonMap.get(entry.id) || null : null;
      },
      summonSlot(summonId) {
        const entry = this.summonEntry(summonId);
        return entry && entry.slot != null ? entry.slot : null;
      },
      isSummonSelected(summonId) {
        return Boolean(this.summonEntry(summonId));
      },
      isSummonPlaced(summonId) {
        const entry = this.summonEntry(summonId);
        return Boolean(entry && entry.slot != null);
      },
      summonTitle(slot) {
        const summon = this.cellSummon(slot);
        if (!summon) return '';
        return `${summon.name} · ${summon.sourceTrait}召唤物\n${summon.desc || summon.hint || ''}`;
      },
      toggleSummon(summon) {
        if (!this.editMode || !this.comp || !summon) return;
        if (!Array.isArray(this.comp.summons)) this.comp.summons = [];
        const entry = this.summonEntry(summon.id);
        if (entry) {
          const index = this.comp.summons.indexOf(entry);
          this.comp.summons.splice(index, 1);
          if (this.selectedSlot != null && this.selectedSlot === entry.slot) this.selectedSlot = null;
          this.touchComp();
          this.saveNow();
          this.showToast(`已移除召唤物「${summon.name}」`, 'ok');
          return;
        }
        let slot = this.selectedSlot;
        if (slot == null || this.unitAt(slot) || this.summonEntryAt(slot)) slot = this.firstEmptySlot();
        if (slot == null) {
          this.showToast('棋盘已满，先移除一个单位吧', 'warn');
          return;
        }
        this.comp.summons.push({ id: summon.id, slot });
        this.selectedSlot = slot;
        this.touchComp();
        this.saveNow();
        this.showToast(`已把召唤物「${summon.name}」放到棋盘`, 'ok');
      },
      placeSummonAt(summonId, slot) {
        if (!this.editMode || !this.comp) return;
        const summon = this.summonMap.get(summonId);
        if (!summon || slot == null || slot < 0 || slot > 27) return;
        const entry = this.summonEntry(summonId);
        if (entry && entry.slot != null) {
          this.performMove(entry.slot, slot);
          return;
        }
        if (this.unitAt(slot) || this.summonEntryAt(slot)) {
          this.showToast('这个位置已经有单位了', 'warn');
          return;
        }
        if (entry) entry.slot = slot;
        else this.comp.summons.push({ id: summonId, slot });
        this.selectedSlot = slot;
        this.touchComp();
        this.saveNow();
        this.showToast(`已把召唤物「${summon.name}」放到棋盘`, 'ok');
      },
      removeSummon() {
        if (!this.editMode || !this.comp || !this.selectedSummon) return;
        const summon = this.selectedSummon.summon;
        const entry = this.selectedSummon.entry;
        const index = asArray(this.comp.summons).indexOf(entry);
        if (index >= 0) this.comp.summons.splice(index, 1);
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.touchComp();
        this.saveNow();
        this.showToast(`已移除召唤物「${summon.name}」`, 'ok');
      },
      isTraitActive(traitName) {
        return this.traits.some((trait) => trait.name === traitName && trait.active);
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
        // 允许重复装备同一件装备（同名装备最多 3 件）
        unit.items.push(itemId);
        this.touchComp();
        this.saveNow();
        this.showToast(`已为 ${champ.name} 装备「${item.name}」`, 'ok');
      },
      unequip(slot, index) {
        if (!this.editMode) return;
        const unit = this.unitAt(slot);
        if (!unit) return;
        const [removed] = unit.items.splice(index, 1);
        this.touchComp();
        this.saveNow();
        if (removed) this.showToast(`已卸下「${this.itemName(removed)}」`, 'ok');
      },
      clearItems() {
        if (!this.editMode || !this.selectedUnit) return;
        if (!this.selectedUnit.unit.items.length) return;
        this.selectedUnit.unit.items = [];
        this.touchComp();
        this.saveNow();
        this.showToast('已清空该弈子的装备', 'ok');
      },
      removeUnit() {
        if (!this.editMode || !this.selectedUnit || !this.comp) return;
        const index = this.comp.units.indexOf(this.selectedUnit.unit);
        if (index >= 0) this.comp.units.splice(index, 1);
        this.selectedSlot = null;
        this.moveFromSlot = null;
        this.touchComp();
        this.saveNow();
        this.showToast('已移除弈子', 'ok');
      },
      changeStar(delta) {
        if (!this.editMode || !this.selectedUnit) return;
        const unit = this.selectedUnit.unit;
        unit.star = ((unit.star - 1 + delta + 3) % 3) + 1;
        this.touchComp();
        this.saveNow();
      },
      startMove() {
        if (!this.editMode || (!this.selectedUnit && !this.selectedSummon)) return;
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
        const fromSummon = this.summonEntryAt(from);
        if (!fromUnit && !fromSummon) return;
        const toUnit = this.unitAt(to);
        const toSummon = this.summonEntryAt(to);
        if (toUnit) toUnit.slot = from;
        if (toSummon) toSummon.slot = from;
        if (fromUnit) fromUnit.slot = to;
        if (fromSummon) fromSummon.slot = to;
        this.selectedSlot = to;
        this.touchComp();
        this.saveNow();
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
      onSummonDragStart(event, slot) {
        if (!this.editMode) {
          event.preventDefault();
          return;
        }
        this.draggingSummonSlot = slot;
        try {
          event.dataTransfer.setData('text/plain', `summon:${slot}`);
          event.dataTransfer.effectAllowed = 'move';
        } catch (err) {
          /* ignore */
        }
      },
      onSummonOptionDragStart(event, summon) {
        if (!this.editMode) {
          event.preventDefault();
          return;
        }
        try {
          event.dataTransfer.setData('text/plain', `summon-add:${summon.id}`);
          event.dataTransfer.effectAllowed = 'copy';
        } catch (err) {
          /* ignore */
        }
      },
      onUnitDragEnd() {
        this.draggingSlot = null;
        this.draggingSummonSlot = null;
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
        this.draggingSummonSlot = null;
        this.dragOverSlot = null;
        if (!raw || !this.editMode) return;
        const separator = raw.indexOf(':');
        const kind = separator >= 0 ? raw.slice(0, separator) : raw;
        const value = separator >= 0 ? raw.slice(separator + 1) : '';
        if (kind === 'champ') this.placeChampAt(value, slot);
        else if (kind === 'item') this.equipItemToSlot(value, slot);
        else if (kind === 'unit') this.performMove(Number(value), slot);
        else if (kind === 'summon') this.performMove(Number(value), slot);
        else if (kind === 'summon-add') this.placeSummonAt(value, slot);
      },

      // ── 持久化 ────────────────────────────────────────────────────────────
      scheduleSave(delay = 30) {
        clearTimeout(this.saveTimer);
        if (this.storageAvailable) this.saveStatus = 'saving';
        this.saveTimer = setTimeout(() => this.saveNow(), delay);
      },
      saveNow() {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
        if (!this.storageAvailable) {
          this.saveStatus = 'unavailable';
          return;
        }
        this.saveStatus = 'saving';
        try {
          // 关键：只序列化用户阵容 / 自定义赛季，不写基础图鉴
          const store = buildUserStore(this.data, BASE_DATA, this.lastEditAt);
          const write = safeSetItem(USER_KEY, JSON.stringify(store));
          if (!write.ok) {
            this.saveStatus = 'error';
            this.saveError = storageErrorMessage(write.error);
            this.storageNotice = this.saveError;
            this.storageNoticeType = 'save';
            this.showToast('本地保存失败，请导出备份或使用云同步', 'error');
            return;
          }
          this.storageAvailable = true;
          this.saveStatus = 'saved';
          this.lastSavedAt = new Date().toISOString();
          this.saveError = '';
          this.storageNotice = '';
          this.storageNoticeType = '';
          safeSetItem(ACTIVE_KEY, this.activeSeasonId);
          // 旧的完整数据存档已经被轻量用户数据替代，释放空间
          safeRemoveItem(LEGACY_KEY);
        } catch (err) {
          console.warn('[JCC] 本地保存失败：', err);
          this.saveStatus = 'error';
          this.saveError = storageErrorMessage(err);
          this.storageNotice = this.saveError;
          this.storageNoticeType = 'save';
          this.showToast('本地保存失败，请导出备份或使用云同步', 'error');
        }
      },
      flushSave() {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
        this.saveNow();
      },
      onVisibilityChange() {
        if (document.visibilityState === 'hidden') this.flushSave();
      },
      onStorageEvent(event) {
        if (event.key === USER_KEY && event.newValue) {
          this.showToast('另一个标签页更新了阵容数据，刷新页面可同步', 'warn');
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
        else if (action === 'githubUpload') this.uploadToGithub();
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
        this.lastEditAt = new Date().toISOString();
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
        this.lastEditAt = new Date().toISOString();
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
        this.lastEditAt = new Date().toISOString();
        this.saveNow();
        this.showToast('已重置为默认数据', 'ok');
      },

      // ── GitHub 云同步 ─────────────────────────────────────────────────────
      openGithubModal() {
        this.githubForm = { ...this.githubSettings };
        this.githubShowToken = false;
        this.githubMessage = '';
        this.githubMessageType = '';
        this.modal = { type: 'github' };
      },
      currentGithubSettings() {
        const form = this.githubForm || {};
        return {
          owner: String(form.owner || '').trim(),
          repo: String(form.repo || '').trim(),
          branch: String(form.branch || 'main').trim() || 'main',
          path: String(form.path || 'data/user_comps.json').trim() || 'data/user_comps.json',
          token: String(form.token || '').trim(),
          autoPull: form.autoPull !== false,
        };
      },
      persistGithubSettings(settings) {
        this.githubSettings = { ...settings };
        this.githubForm = { ...settings };
        const write = safeSetItem(GITHUB_KEY, JSON.stringify(settings));
        return write.ok;
      },
      saveGithubSettings() {
        const settings = this.currentGithubSettings();
        if (!settings.owner || !settings.repo || !settings.path) {
          this.githubMessage = '请填写 GitHub 用户名、仓库名和文件路径';
          this.githubMessageType = 'error';
          return;
        }
        const ok = this.persistGithubSettings(settings);
        this.githubMessage = ok ? '设置已保存到本浏览器' : '设置保存失败（浏览器存储不可用），仅本次会话有效';
        this.githubMessageType = ok ? 'ok' : 'warn';
        this.showToast(ok ? '云同步设置已保存' : '设置仅本次会话有效', ok ? 'ok' : 'warn');
      },
      clearGithubToken() {
        this.githubForm.token = '';
        this.githubSettings.token = '';
        safeSetItem(GITHUB_KEY, JSON.stringify(this.githubSettings));
        this.githubMessage = 'Token 已清除';
        this.githubMessageType = 'ok';
      },
      encodeGithubPath(path) {
        return String(path || '')
          .split('/')
          .filter(Boolean)
          .map((part) => encodeURIComponent(part))
          .join('/');
      },
      githubContentsUrl(settings) {
        return `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${this.encodeGithubPath(settings.path)}`;
      },
      githubRawUrl(settings) {
        return `https://raw.githubusercontent.com/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/${encodeURIComponent(settings.branch)}/${this.encodeGithubPath(settings.path)}`;
      },
      githubHeaders(token) {
        return {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          Authorization: `Bearer ${token}`,
        };
      },
      async githubError(res) {
        try {
          const data = await res.json();
          return data.message || `HTTP ${res.status}`;
        } catch (err) {
          return `HTTP ${res.status}`;
        }
      },
      b64EncodeUnicode(text) {
        const bytes = new TextEncoder().encode(String(text || ''));
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        return btoa(binary);
      },
      b64DecodeUnicode(base64) {
        const binary = atob(String(base64 || '').replace(/\s+/g, ''));
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return new TextDecoder().decode(bytes);
      },
      normalizeCloudPayload(payload) {
        if (payload && Array.isArray(payload.seasons)) {
          const full = normalizeData(payload);
          if (!full) throw new Error('云端完整数据格式异常');
          return buildUserStore(full, BASE_DATA);
        }
        if (payload && (payload.format === 'jcc-user-data' || payload.seasonComps || payload.customSeasons)) {
          return normalizeUserStore(payload);
        }
        throw new Error('云端 JSON 不是阵容数据格式');
      },
      async fetchCloudStore(settings, { useApi = false, allow404 = false } = {}) {
        if (useApi && settings.token) {
          const url = `${this.githubContentsUrl(settings)}?ref=${encodeURIComponent(settings.branch)}`;
          const res = await fetch(url, { headers: this.githubHeaders(settings.token), cache: 'no-store' });
          if (res.status === 404) {
            if (allow404) return null;
            throw new Error('云端文件不存在');
          }
          if (!res.ok) throw new Error(await this.githubError(res));
          const data = await res.json();
          const text = this.b64DecodeUnicode(data.content || '');
          return this.normalizeCloudPayload(JSON.parse(text));
        }
        const res = await fetch(`${this.githubRawUrl(settings)}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.status === 404) {
          if (allow404) return null;
          throw new Error('云端文件不存在');
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return this.normalizeCloudPayload(await res.json());
      },
      askUploadGithub() {
        const settings = this.currentGithubSettings();
        if (!settings.owner || !settings.repo || !settings.path) {
          this.githubMessage = '请先填写用户名、仓库名和文件路径';
          this.githubMessageType = 'error';
          return;
        }
        if (!settings.token) {
          this.githubMessage = '上传需要 Personal Access Token（Contents: Read and write）';
          this.githubMessageType = 'error';
          return;
        }
        this.modal = {
          type: 'confirm',
          title: '上传到 GitHub',
          message: `将覆盖 ${settings.owner}/${settings.repo} 的 ${settings.path}（分支 ${settings.branch}）。上传后该文件对仓库可见。`,
          confirmText: '覆盖上传',
          action: 'githubUpload',
          payload: null,
        };
      },
      async uploadToGithub() {
        const settings = this.currentGithubSettings();
        if (!settings.token) {
          this.githubMessage = '请先填写 Personal Access Token';
          this.githubMessageType = 'error';
          return;
        }
        this.githubBusy = true;
        this.githubMessage = '正在上传…';
        this.githubMessageType = '';
        try {
          const store = buildUserStore(this.data, BASE_DATA, this.lastEditAt);
          store.updatedAt = new Date().toISOString();
          const content = this.b64EncodeUnicode(JSON.stringify(store, null, 2));
          let sha = '';
          const getUrl = `${this.githubContentsUrl(settings)}?ref=${encodeURIComponent(settings.branch)}`;
          const getRes = await fetch(getUrl, { headers: this.githubHeaders(settings.token), cache: 'no-store' });
          if (getRes.ok) {
            const current = await getRes.json();
            sha = current.sha || '';
          } else if (getRes.status !== 404) {
            throw new Error(await this.githubError(getRes));
          }
          const body = {
            message: `chore: sync JCC comps ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
            content,
            branch: settings.branch,
          };
          if (sha) body.sha = sha;
          const putRes = await fetch(this.githubContentsUrl(settings), {
            method: 'PUT',
            headers: { ...this.githubHeaders(settings.token), 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
          if (!putRes.ok) throw new Error(await this.githubError(putRes));
          const result = await putRes.json();
          this.persistGithubSettings(settings);
          this.githubMessage = `已上传 ${countUserComps(store)} 套阵容 · ${result.commit?.html_url || '提交成功'}`;
          this.githubMessageType = 'ok';
          this.modal = { type: 'github' };
          this.showToast('☁️ 已上传到 GitHub', 'ok');
        } catch (err) {
          this.githubMessage = `上传失败：${err.message}`;
          this.githubMessageType = 'error';
          this.modal = { type: 'github' };
          this.showToast(`上传失败：${err.message}`, 'error');
        } finally {
          this.githubBusy = false;
        }
      },
      async pullFromGithub(auto = false) {
        const settings = auto ? { ...this.githubSettings } : this.currentGithubSettings();
        if (!settings.owner || !settings.repo || !settings.path) {
          if (!auto) {
            this.githubMessage = '请先填写用户名、仓库名和文件路径';
            this.githubMessageType = 'error';
          }
          return;
        }
        if (auto && (!settings.autoPull || settings.autoPull === false)) return;
        if (!auto) {
          this.githubBusy = true;
          this.githubMessage = '正在从 GitHub 拉取…';
          this.githubMessageType = '';
        }
        try {
          const remote = await this.fetchCloudStore(settings, {
            useApi: Boolean(settings.token),
            allow404: auto,
          });
          if (!remote) {
            if (!auto) {
              this.githubMessage = '云端文件不存在';
              this.githubMessageType = 'warn';
            }
            return;
          }
          const local = buildUserStore(this.data, BASE_DATA, this.lastEditAt);
          if (auto) {
            const localHas = hasUserContent(local);
            const remoteHas = hasUserContent(remote);
            if (!remoteHas) return;
            const localTime = this.lastEditAt || this.initialStoreUpdatedAt || local.lastEditAt || '';
            const remoteTime = remote.updatedAt || '';
            if (localHas && (!remoteTime || (localTime && remoteTime <= localTime))) return;
          }
          // 自动拉取时本地阵容优先（只补充云端独有阵容，绝不覆盖本地编辑）
          // 手动「从 GitHub 拉取」时云端版本优先，但仍保留本地独有阵容
          const merged = mergeUserStores(local, remote, !auto);
          this.applyUserStore(merged);
          const remoteCount = countUserComps(remote);
          this.githubMessage = auto
            ? `已自动合并云端 ${remoteCount} 套阵容`
            : `已从云端合并 ${remoteCount} 套阵容（本地阵容保留）`;
          this.githubMessageType = 'ok';
          if (!auto) this.persistGithubSettings(settings);
          this.showToast(auto ? '☁️ 已自动合并云端阵容' : '☁️ 已从 GitHub 拉取', 'ok');
        } catch (err) {
          if (!auto) {
            this.githubMessage = `拉取失败：${err.message}${!settings.token ? '（私有仓库请填写 Token）' : ''}`;
            this.githubMessageType = 'error';
            this.showToast(`拉取失败：${err.message}`, 'error');
          } else {
            console.warn('[JCC] 自动拉取云端阵容失败：', err);
          }
        } finally {
          if (!auto) this.githubBusy = false;
        }
      },
      async autoPullCloud() {
        const settings = this.githubSettings;
        if (!settings.autoPull || !settings.owner || !settings.repo || !settings.path) return;
        await this.pullFromGithub(true);
      },
      applyUserStore(store) {
        const next = hydrateDataFromStore(BASE_DATA, store);
        this.data = next;
        if (!next.seasons.some((season) => season.id === this.activeSeasonId)) {
          this.activeSeasonId = next.defaultSeasonId || next.seasons[0].id;
        }
        this.lastEditAt = store.lastEditAt || new Date().toISOString();
        this.saveNow();
      },
      downloadUserStore() {
        const store = buildUserStore(this.data, BASE_DATA, this.lastEditAt);
        this.downloadFile(
          `jcc-user-comps-${this.dateStamp()}.json`,
          JSON.stringify(store, null, 2),
          'application/json;charset=utf-8'
        );
        this.showToast('已导出用户阵容（云同步 JSON）', 'ok');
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
