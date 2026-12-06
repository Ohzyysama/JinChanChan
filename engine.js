/* 金铲铲 · 阵容工坊 —— 羁绊计算引擎
 * 纯函数，无 DOM 依赖；浏览器挂到 window.TraitEngine，Node 可直接 require 用于测试。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TraitEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COST_COLORS = {
    1: '#8a93a6',
    2: '#3fae6a',
    3: '#3b82f6',
    4: '#a855f7',
    5: '#e2b76b',
    6: '#f0f0f0',
    7: '#ff5ec4',
  };

  const STYLE_LABELS = {
    0: '未激活',
    1: '青铜',
    3: '白银',
    4: '黄金',
    5: '炫彩',
    6: '独特',
  };

  const TIER_COLORS = {
    0: '#4a5570',
    1: '#b0794a',
    3: '#c4ccdc',
    4: '#e2b76b',
    5: '#b98cff',
    6: '#7fd8d0',
  };

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function toInt(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * 官方数据里 style 的取值并不完全统一：
   * 1 青铜、3 白银、4 黄金、5 炫彩、6 独特；旧赛季可能没有 style。
   * 对缺失/异常值按档位数量自动分配，保证旧数据也能正确展示。
   */
  function styleForTier(style, index, total, minUnits) {
    let n = Number(style);
    if (n === 2) n = 3;
    if (n >= 7) n = 5;
    if ([1, 3, 4, 5, 6].includes(n)) return n;
    const palette = total <= 1
      ? [minUnits <= 1 ? 6 : 1]
      : total === 2
        ? [1, 4]
        : total === 3
          ? [1, 3, 4]
          : [1, 3, 4, 5];
    return palette[Math.min(Math.max(index, 0), palette.length - 1)];
  }

  /**
   * 统一档位格式：minUnits 升序、同人数去重、补齐 style。
   * 接受 tiers:[{minUnits,style}] 或官方原生的 effects:[{minUnits,style}]。
   */
  function normalizeTiers(rawTiers) {
    const source = asArray(rawTiers)
      .map((tier) => ({
        minUnits: toInt(tier && (tier.minUnits != null ? tier.minUnits : tier.min), 0),
        style: toInt(tier && tier.style, 0),
      }))
      .filter((tier) => tier.minUnits > 0)
      .sort((a, b) => a.minUnits - b.minUnits);

    const byMinUnits = new Map();
    for (const tier of source) {
      if (!byMinUnits.has(tier.minUnits)) {
        byMinUnits.set(tier.minUnits, tier);
      } else if (tier.style > byMinUnits.get(tier.minUnits).style) {
        byMinUnits.set(tier.minUnits, tier);
      }
    }

    const list = Array.from(byMinUnits.values()).sort((a, b) => a.minUnits - b.minUnits);
    return list.map((tier, index) => ({
      minUnits: tier.minUnits,
      style: styleForTier(tier.style, index, list.length, tier.minUnits),
    }));
  }

  /**
   * 自动羁绊计算
   *
   * 规则：
   * 1. 同名弈子只计算一次基础羁绊（按 champion.id 去重）。
   * 2. 转职纹章：如果装备 grantTrait 且该弈子原本不具备该羁绊，则人数 +1。
   *    同名弈子携带同名纹章也只算一次；同一弈子重复携带同一纹章不叠加。
   * 3. 弈子本来就具备的羁绊，不会被纹章重复计算。
   * 4. 取「已达到的最高档位」作为当前档位；全部按「已激活 > 档位高 > 人数多」排序。
   */
  function calculateTraits(comp, season) {
    const units = asArray(comp && comp.units);
    const championById = new Map();
    const itemById = new Map();
    const traitByName = new Map();

    for (const champ of asArray(season && season.champions)) {
      if (champ && champ.id) championById.set(champ.id, champ);
    }
    for (const item of asArray(season && season.items)) {
      if (item && item.id) itemById.set(item.id, item);
    }
    for (const trait of asArray(season && season.traits)) {
      if (trait && trait.name) traitByName.set(trait.name, trait);
    }

    /** @type {Map<string, Set<string>>} traitName -> 去重后的贡献者 key */
    const members = new Map();
    function addMember(traitName, key) {
      if (!traitName) return;
      if (!members.has(traitName)) members.set(traitName, new Set());
      members.get(traitName).add(key);
    }

    for (const unit of units) {
      if (!unit) continue;
      const champ = championById.get(unit.champId);
      if (!champ) continue;

      const baseTraits = new Set(asArray(champ.traits).filter(Boolean));
      // 基础羁绊：同名弈子只算一次
      for (const traitName of baseTraits) {
        addMember(traitName, `champ:${champ.id}`);
      }

      // 转职纹章：只补弈子原本没有的羁绊
      const granted = new Set();
      for (const itemId of asArray(unit.items)) {
        const item = itemById.get(itemId);
        const grantTrait = item && item.grantTrait;
        if (!grantTrait || baseTraits.has(grantTrait)) continue;
        granted.add(grantTrait);
      }
      for (const traitName of granted) {
        // 同名弈子带同纹章只算一次；不同弈子各算一次
        addMember(traitName, `emblem:${champ.id}:${traitName}`);
      }
    }

    const results = [];
    for (const [traitName, keys] of members) {
      const def = traitByName.get(traitName) || { name: traitName, icon: '', desc: '' };
      const tiers = normalizeTiers(
        def.tiers && def.tiers.length ? def.tiers : def.effects
      );
      const effectiveTiers = tiers.length ? tiers : [{ minUnits: 1, style: 6 }];
      const count = keys.size;

      let activeIndex = -1;
      for (let i = 0; i < effectiveTiers.length; i++) {
        if (count >= effectiveTiers[i].minUnits) activeIndex = i;
      }
      const activeTier = activeIndex >= 0 ? effectiveTiers[activeIndex] : null;

      results.push({
        name: traitName,
        icon: def.icon || '',
        desc: def.desc || '',
        count,
        tiers: effectiveTiers,
        active: Boolean(activeTier),
        style: activeTier ? activeTier.style : 0,
        tierIndex: activeIndex,
        tier: activeTier,
        next: effectiveTiers[activeIndex + 1] || null,
      });
    }

    results.sort((a, b) => {
      // 已激活优先
      if (a.active !== b.active) return a.active ? -1 : 1;
      // 档位高优先
      if (a.tierIndex !== b.tierIndex) return b.tierIndex - a.tierIndex;
      // 人数多优先
      if (a.count !== b.count) return b.count - a.count;
      // 同档同人数时，风格高的优先
      if (a.style !== b.style) return b.style - a.style;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });

    return results;
  }

  function costColor(cost) {
    return COST_COLORS[toInt(cost, 1)] || COST_COLORS[1];
  }

  function styleLabel(style) {
    return STYLE_LABELS[toInt(style, 0)] || STYLE_LABELS[0];
  }

  function tierColor(style) {
    return TIER_COLORS[toInt(style, 0)] || TIER_COLORS[0];
  }

  return {
    calculateTraits,
    normalizeTiers,
    styleForTier,
    costColor,
    styleLabel,
    tierColor,
    COST_COLORS,
    STYLE_LABELS,
    TIER_COLORS,
  };
});
