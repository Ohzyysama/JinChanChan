#!/usr/bin/env node
/**
 * 羁绊计算引擎回归测试
 * 运行：node scripts/test_engine.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const engine = require(path.join(ROOT, 'engine.js'));

let passed = 0;
let failed = 0;

function assert(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function loadDefaultData() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data', 'defaultData.js'), 'utf8'), sandbox, {
    timeout: 3000,
  });
  return sandbox.window.DEFAULT_DATA;
}

console.log('\n=== 金铲铲 · 阵容工坊 引擎测试 ===\n');

// ── 1. 内置 S1「虚空斗刺」示例 ─────────────────────────────────────────────
console.log('1) S1 虚空斗刺示例阵容');
const data = loadDefaultData();
const s1 = data.seasons.find((s) => s.id === 's1-spacetime');
const comp = s1.comps.find((c) => c.name === '虚空斗刺');
const s1Traits = engine.calculateTraits(comp, s1);
const countMap = Object.fromEntries(s1Traits.map((t) => [t.name, t.count]));

assert('上场弈子为 8 个', comp.units.length === 8, `实际 ${comp.units.length}`);
assert('4 虚空', countMap['虚空'] === 4, `实际 ${countMap['虚空']}`);
assert('4 斗士', countMap['斗士'] === 4, `实际 ${countMap['斗士']}`);
assert('3 潜行者', countMap['潜行者'] === 3, `实际 ${countMap['潜行者']}`);
assert('2 游侠', countMap['游侠'] === 2, `实际 ${countMap['游侠']}`);
assert('1 机器人', countMap['机器人'] === 1, `实际 ${countMap['机器人']}`);
assert('1 豪侠', countMap['豪侠'] === 1, `实际 ${countMap['豪侠']}`);
const activeNames = s1Traits.filter((t) => t.active).map((t) => t.name);
assert('虚空 4 人已激活', activeNames.includes('虚空'), activeNames.join(','));
assert('斗士 4 人已激活', activeNames.includes('斗士'), activeNames.join(','));
assert('潜行者 3 人已激活', activeNames.includes('潜行者'), activeNames.join(','));
assert('游侠 2 人已激活', activeNames.includes('游侠'), activeNames.join(','));
assert('机器人 1 人已激活（独特档）', activeNames.includes('机器人'), activeNames.join(','));
assert('豪侠 1 人未激活（档位 3）', !activeNames.includes('豪侠'), activeNames.join(','));
assert('排序：已激活在前', !s1Traits.some((t, i) => i > 0 && !s1Traits[i - 1].active && t.active));

// ── 2. 构造数据：同名去重 / 纹章 / 多档位 ─────────────────────────────────
console.log('\n2) 同名去重、转职纹章与多档位');
const season = {
  champions: [
    { id: 'a', name: '甲', cost: 1, traits: ['虚空', '斗士'] },
    { id: 'b', name: '乙', cost: 1, traits: ['斗士'] },
    { id: 'c', name: '丙', cost: 1, traits: ['游侠'] },
  ],
  traits: [
    { name: '虚空', tiers: [{ minUnits: 2, style: 1 }, { minUnits: 4, style: 4 }] },
    { name: '斗士', tiers: [{ minUnits: 2, style: 1 }, { minUnits: 4, style: 3 }, { minUnits: 6, style: 4 }] },
    { name: '游侠', tiers: [{ minUnits: 2, style: 1 }, { minUnits: 4, style: 4 }] },
    { name: '秘术', tiers: [{ minUnits: 2, style: 1 }, { minUnits: 4, style: 4 }] },
  ],
  items: [
    { id: 'void-emblem', name: '虚空纹章', grantTrait: '虚空' },
    { id: 'arcana-emblem', name: '秘术纹章', grantTrait: '秘术' },
    { id: 'ranger-emblem', name: '游侠纹章', grantTrait: '游侠' },
  ],
};
const makeComp = (units) => ({ id: 'test', name: '测试', units });

// 同名甲出现两次 + 一个乙：斗士应为 2（不是 3）
let traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 2, items: [] },
    { slot: 1, champId: 'a', star: 2, items: [] },
    { slot: 2, champId: 'b', star: 2, items: [] },
  ]),
  season
);
let map = Object.fromEntries(traits.map((t) => [t.name, t.count]));
assert('同名弈子基础羁绊只算一次', map['斗士'] === 2, `实际 ${map['斗士']}`);
assert('虚空仍为 1（甲只算一次）', map['虚空'] === 1, `实际 ${map['虚空']}`);

// 纹章：乙没有虚空，给乙带虚空纹章 -> 虚空 2；甲本来有虚空，带虚空纹章不加
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 2, items: ['void-emblem'] },
    { slot: 1, champId: 'b', star: 2, items: ['void-emblem'] },
  ]),
  season
);
map = Object.fromEntries(traits.map((t) => [t.name, t.count]));
assert('转职纹章补未拥有的羁绊 +1', map['虚空'] === 2, `实际 ${map['虚空']}`);
assert('原有羁绊不被纹章重复计算', map['斗士'] === 2, `实际 ${map['斗士']}`);

// 同一弈子重复带同一纹章，不应叠加；两个不同弈子各带秘术纹章应 +2
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 1, items: ['arcana-emblem', 'arcana-emblem'] },
    { slot: 1, champId: 'b', star: 1, items: ['arcana-emblem'] },
  ]),
  season
);
map = Object.fromEntries(traits.map((t) => [t.name, t.count]));
assert('同一弈子重复纹章不叠加', map['秘术'] === 2, `实际 ${map['秘术']}`);

// 同名弈子各带同一纹章，只算一次（延续同名不重复规则）
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 1, items: ['ranger-emblem'] },
    { slot: 1, champId: 'a', star: 1, items: ['ranger-emblem'] },
  ]),
  season
);
map = Object.fromEntries(traits.map((t) => [t.name, t.count]));
assert('同名弈子同纹章只算一次', map['游侠'] === 1, `实际 ${map['游侠']}`);

// 多档位：甲+乙 + 3 个纹章 = 5 斗士？不，这里测斗士 2 -> 青铜档
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 1, items: [] },
    { slot: 1, champId: 'b', star: 1, items: [] },
  ]),
  season
);
const fighter = traits.find((t) => t.name === '斗士');
assert('2 斗士命中第一档', fighter && fighter.active && fighter.tier.minUnits === 2);
assert('2 斗士档位为青铜', fighter && fighter.style === 1, `实际 style ${fighter && fighter.style}`);
assert('下一档位为 4 人', fighter && fighter.next && fighter.next.minUnits === 4);

// 多档位：4 斗士 -> 第二档白银
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 1, items: [] },
    { slot: 1, champId: 'b', star: 1, items: [] },
    { slot: 2, champId: 'a', star: 1, items: [] },
    { slot: 3, champId: 'b', star: 1, items: [] },
  ]),
  season
);
const fighter4 = traits.find((t) => t.name === '斗士');
assert('同名重复不会把 2 斗士变成 4 斗士', fighter4 && fighter4.count === 2, `实际 ${fighter4 && fighter4.count}`);

// 直接构造 4 个不同斗士
season.champions.push(
  { id: 'd', name: '丁', cost: 1, traits: ['斗士'] },
  { id: 'e', name: '戊', cost: 1, traits: ['斗士'] }
);
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'a', star: 1, items: [] },
    { slot: 1, champId: 'b', star: 1, items: [] },
    { slot: 2, champId: 'd', star: 1, items: [] },
    { slot: 3, champId: 'e', star: 1, items: [] },
  ]),
  season
);
const fighter4b = traits.find((t) => t.name === '斗士');
assert('4 个不同斗士命中第二档', fighter4b && fighter4b.count === 4 && fighter4b.tier.minUnits === 4);
assert('第二档为白银', fighter4b && fighter4b.style === 3, `实际 style ${fighter4b && fighter4b.style}`);

// 4 游侠 + 2 秘术：已激活优先，然后档位高，再人数多
traits = engine.calculateTraits(
  makeComp([
    { slot: 0, champId: 'c', star: 1, items: ['ranger-emblem', 'ranger-emblem'] },
    { slot: 1, champId: 'a', star: 1, items: ['ranger-emblem'] },
    { slot: 2, champId: 'b', star: 1, items: ['ranger-emblem'] },
    { slot: 3, champId: 'd', star: 1, items: ['ranger-emblem', 'arcana-emblem'] },
    { slot: 4, champId: 'e', star: 1, items: ['arcana-emblem'] },
  ]),
  season
);
const idxRanger = traits.findIndex((t) => t.name === '游侠');
const idxArcana = traits.findIndex((t) => t.name === '秘术');
assert('游侠达到 4 人第二档', traits[idxRanger] && traits[idxRanger].count === 4 && traits[idxRanger].tier.minUnits === 4);
assert('已激活同档时人数多者优先', idxRanger >= 0 && idxRanger < idxArcana, `游侠 ${idxRanger} / 秘术 ${idxArcana}`);

// 未激活羁绊排在最后
traits = engine.calculateTraits(makeComp([{ slot: 0, champId: 'c', star: 1, items: [] }]), season);
assert('未激活羁绊存在且排在已激活后', traits.length === 1 && !traits[0].active);

// ── 3. 数据完整性 ─────────────────────────────────────────────────────────
console.log('\n3) 生成数据完整性');
assert('至少 5 个赛季', data.seasons.length >= 5, `实际 ${data.seasons.length}`);
assert('每个赛季至少有 1 个弈子', data.seasons.every((s) => s.champions.length > 0));
assert('每个赛季至少有 1 个羁绊', data.seasons.every((s) => s.traits.length > 0));
assert('每个赛季至少有 1 件装备', data.seasons.every((s) => s.items.length > 0));
assert('S12 有转职纹章', data.seasons.find((s) => s.id === 's12').items.some((i) => i.type === 'emblem'));
assert('S10 有转职纹章', data.seasons.find((s) => s.id === 's10').items.some((i) => i.type === 'emblem'));
assert('S1 示例包含装备', comp.units.some((u) => u.items.length >= 3));

// ── 4. S19 金铲铲官方最新赛季 ─────────────────────────────────────────────
console.log('\n4) S19 官方最新赛季');
const s19 = data.seasons.find((s) => s.tag === 'S19');
assert('存在 S19 棱彩音乐盛典', Boolean(s19) && s19.name === '棱彩音乐盛典');
assert('S19 有至少 90 个弈子', s19 && s19.champions.length >= 90, s19 && `实际 ${s19.champions.length}`);
assert('S19 有至少 40 个羁绊', s19 && s19.traits.length >= 40, s19 && `实际 ${s19.traits.length}`);
assert('S19 有 7 费单位', s19 && s19.champions.some((c) => c.cost === 7));
assert('S19 有 K/DA 纹章', s19 && s19.items.some((i) => i.type === 'emblem' && i.grantTrait === 'K/DA'));
assert('S19 阿卡丽保留双形态', s19 && s19.champions.filter((c) => c.name.includes('阿卡丽')).length === 2);
assert('7 费有独立费用色', engine.costColor(7) !== engine.costColor(5));
assert('S19 标准成装 + 纹章齐全', s19 && s19.items.filter((i) => i.type === 'completed').length === 39 && s19.items.filter((i) => i.type === 'emblem').length === 21);
assert('S19 有 4 个召唤物', s19 && s19.summons.length === 4, s19 && `实际 ${s19.summons?.length}`);
assert('摇滚恶魔召唤剑魔', s19 && s19.summons.some((s) => s.name === '剑魔' && s.sourceTrait === '摇滚恶魔' && s.officialName === '地狱偶像'));
assert('海之歌包含邦戈鼓/排箫', s19 && s19.summons.some((s) => s.name === '邦戈鼓' && s.sourceTrait === '海之歌') && s19.summons.some((s) => s.name === '排箫' && s.sourceTrait === '海之歌'));

console.log(`\n=== 结果：${passed} 通过 / ${failed} 失败 ===\n`);
if (failed) process.exitCode = 1;
