#!/usr/bin/env node
/**
 * 金铲铲 · 阵容工坊 —— 官方赛季数据同步脚本
 *
 * 数据源：CommunityDragon 云顶之弈简体中文数据包
 *   - 最新：https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json
 *   - 历史：https://raw.communitydragon.org/<14.3|14.8|14.17>/cdragon/tft/zh_cn.json
 *
 * 用法：
 *   node scripts/fetch_seasons.mjs
 *   node scripts/fetch_seasons.mjs --audit        # 打印 latest / pbe 的全部 setData
 *   node scripts/fetch_seasons.mjs --no-history   # 只同步最新赛季
 *   node scripts/fetch_seasons.mjs --no-jcc       # 跳过金铲铲官方资料库
 *   node scripts/fetch_seasons.mjs --history "10:14.3,11:14.8,12:14.17"  # 指定赛季与版本号
 *
 * 输出：
 *   data/defaultData.js     网页运行时直接加载的静态数据
 *   data/fetch-report.json  本次抓取结果报告
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const OUT_FILE = path.join(DATA_DIR, 'defaultData.js');
const REPORT_FILE = path.join(DATA_DIR, 'fetch-report.json');

const LATEST_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json';
const HISTORICAL = [
  { number: 12, name: '魔法大乱斗', version: '14.17', fallbacks: ['14.16', '14.18', '14.15', '14.19'] },
  { number: 11, name: '画之灵', version: '14.8', fallbacks: ['14.7', '14.9', '14.6', '14.10'] },
  { number: 10, name: '强音争霸', version: '14.3', fallbacks: ['14.2', '14.4', '14.1', '14.5', '13.24'] },
];
const SET1_VERSION = '9.22';
const SET1_URL = `https://raw.communitydragon.org/${SET1_VERSION}/cdragon/tft/zh_cn.json`;

// 金铲铲官方资料库（当 CommunityDragon 的 cdragon/tft 尚未更新新赛季时使用）
const JCC_BASIC_CONFIG_URL = 'https://jcc.qq.com/data-js/basicConfig.js';
const JCC_FRAMEWORK_URL = 'https://jcc.qq.com/act/JCCFramework/JCCFrameworkChina.umd.js';
const JCC_COST_MAX = 7;

const KNOWN_SET_NAMES = {
  10: '强音争霸',
  11: '画之灵',
  12: '魔法大乱斗',
  13: '双城之战2',
  14: '赛博之城',
};

const S1_NAME_MAP = {
  '德玛西亚之力': '盖伦',
  '寒冰射手': '艾希',
  '复仇焰魂': '布兰德',
  '诺克萨斯统领': '斯维因',
  '暗夜猎手': '薇恩',
  '暗裔剑魔': '亚托克斯',
  '九尾妖狐': '阿狸',
  '离群之刺': '阿卡丽',
  '冰晶凤凰': '艾尼维亚',
  '铸星龙王': '奥瑞利安·索尔',
  '蒸汽机器人': '布里茨',
  '弗雷尔卓德之心': '布隆',
  '虚空恐惧': '科加斯',
  '诺克萨斯之手': '德莱厄斯',
  '荣耀行刑官': '德莱文',
  '蜘蛛女皇': '伊莉丝',
  '痛苦之拥': '伊芙琳',
  '无双剑姬': '菲奥娜',
  '海洋之灾': '普朗克',
  '迷失之牙': '纳尔',
  '法外狂徒': '格雷福斯',
  '死亡颂唱者': '卡尔萨斯',
  '虚空行者': '卡萨丁',
  '不祥之刃': '卡特琳娜',
  '正义天使': '凯尔',
  '狂暴之心': '凯南',
  '虚空掠夺者': '卡兹克',
  '永猎双子': '千珏',
  '曙光女神': '蕾欧娜',
  '冰霜女巫': '丽桑卓',
  '圣枪游侠': '卢锡安',
  '仙灵女巫': '璐璐',
  '赏金猎人': '厄运小姐',
  '铁铠冥魂': '莫德凯撒',
  '堕落天使': '莫甘娜',
  '狂野女猎手': '奈德丽',
  '圣锤之毅': '波比',
  '血港鬼影': '派克',
  '虚空遁地兽': '雷克塞',
  '傲之追猎者': '雷恩加尔',
  '北地之怒': '瑟庄妮',
  '暮光之眼': '慎',
  '龙血武姬': '希瓦娜',
  '麦林炮手': '崔丝塔娜',
  '惩戒之箭': '韦鲁斯',
  '邪恶小法师': '维迦',
  '雷霆咆哮': '沃利贝尔',
  '祖安怒兽': '沃里克',
  '疾风剑豪': '亚索',
  '影流之主': '劫',
  '卡牌大师': '崔斯特',
  '暴走萝莉': '金克丝',
  '皮城执法官': '蔚',
  '青钢影': '卡蜜尔',
  '未来守护者': '杰斯',
  '不屈之枪': '潘森',
  '虚空之女': '卡莎',
};

const S1_ALIASES = {
  '卡莎': ['卡莎', '虚空之女'],
  '科加斯': ['大虫子', '虚空恐惧'],
  '卡兹克': ['螳螂', '虚空掠夺者'],
  '雷克塞': ['挖掘机', '虚空遁地兽'],
  '蔚': ['蔚', '皮城执法官'],
  '布里茨': ['机器人', '蒸汽机器人'],
  '派克': ['派克', '海上幽影', '血港鬼影'],
  '千珏': ['千珏', '永猎双子'],
  '伊芙琳': ['伊芙琳', '痛苦之拥'],
  '薇恩': ['薇恩', '暗夜猎手'],
  '亚索': ['亚索', '疾风剑豪'],
  '劫': ['劫', '影流之主'],
  '阿卡丽': ['阿卡丽', '离群之刺'],
};

const S1_TRAIT_RENAME = {
  '海盗': '豪侠',
  '刺客': '潜行者',
};

// 常用外号，方便在搜索框直接输入「大虫子」「挖掘机」等
const COMMON_ALIASES = {
  '科加斯': ['大虫子'],
  '卡兹克': ['螳螂'],
  '雷克塞': ['挖掘机'],
  '布里茨': ['机器人'],
  '薇恩': ['vn'],
  '卡莎': ['虚空之女'],
  '千珏': ['永猎双子'],
  '派克': ['血港鬼影', '海上幽影'],
  '瑟提': ['腕豪'],
  '塔姆': ['河流之王'],
  '厄斐琉斯': ['月男'],
  '金克丝': ['爆爆'],
  '阿卡丽': ['阿卡丽'],
  '莫甘娜': ['莫甘娜'],
};

// S19 特殊召唤物：不计入 28 格棋盘 / 羁绊人数，单独在阵容里展示
const JCC_SUMMON_META = {
  '地狱偶像': {
    name: '剑魔',
    officialName: '地狱偶像',
    sourceTrait: '摇滚恶魔',
    hint: '摇滚恶魔(3)召唤',
    aliases: ['剑魔', '亚托克斯', '地狱偶像'],
    desc: '摇滚恶魔(3)召唤的【地狱偶像】（剑魔）。强度随摇滚恶魔弈子的总星级提升。',
  },
};

// 海之歌(Beach Pop) 的乐器与玛尔扎哈【作曲家】任务里商店的 5 件乐器不是同一套。
// 海之歌在 3/5 档提供邦戈鼓/排箫，7 档可从当前对局乐器中自选；具体可选池每局不同。
const JCC_SEA_INSTRUMENTS = [
  {
    name: '邦戈鼓',
    sourceTrait: '海之歌',
    hint: '海之歌(3)乐器 · 回蓝/伤害增幅',
    aliases: ['邦戈鼓', 'Bongo', 'bongo'],
    desc: '海之歌(3)提供的可放置乐器：为邻格友军提供回蓝与伤害增幅。',
  },
  {
    name: '排箫',
    sourceTrait: '海之歌',
    hint: '海之歌(5)乐器 · 生命回复',
    aliases: ['排箫', 'Pan Flute', 'pan flute'],
    desc: '海之歌(5)提供的可放置乐器：提高邻格友军的生命值回复速率。',
  },
  {
    name: '自选乐器',
    sourceTrait: '海之歌',
    hint: '海之歌(7)自选 · 每局不同',
    aliases: ['自选乐器', '乐器'],
    desc: '海之歌(7)可从当前对局的乐器中选择一件，提供独特团队效果；每局可选乐器不同。',
  },
];

const S1_FALLBACK_CHAMPIONS = [
  { name: '卡莎', title: '虚空之女', cost: 5, traits: ['虚空', '游侠', '潜行者'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Kaisa.TFT_Set1_KaiSa.dds' },
  { name: '科加斯', title: '虚空恐惧', cost: 4, traits: ['虚空', '斗士'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Chogath.dds' },
  { name: '卡兹克', title: '虚空掠夺者', cost: 1, traits: ['虚空', '潜行者'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Khazix.dds' },
  { name: '雷克塞', title: '虚空遁地兽', cost: 2, traits: ['虚空', '斗士'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Reksai.dds' },
  { name: '蔚', title: '皮城执法官', cost: 3, traits: ['海克斯科技', '斗士'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Vi.dds' },
  { name: '布里茨', title: '蒸汽机器人', cost: 2, traits: ['机器人', '斗士'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Blitzcrank.dds' },
  { name: '派克', title: '海上幽影', cost: 2, traits: ['豪侠', '潜行者'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Pyke.dds' },
  { name: '千珏', title: '永猎双子', cost: 4, traits: ['暗影', '游侠'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Kindred.dds' },
  { name: '伊芙琳', title: '痛苦之拥', cost: 3, traits: ['恶魔', '潜行者'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Evelyn.dds' },
  { name: '薇恩', title: '暗夜猎手', cost: 1, traits: ['贵族', '游侠'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Vayne.dds' },
  { name: '卡尔萨斯', title: '死亡颂唱者', cost: 5, traits: ['暗影', '法师'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Karthus.dds' },
  { name: '阿狸', title: '九尾妖狐', cost: 2, traits: ['狂野', '法师'], icon: 'ASSETS/UX/TFT/ChampionSplashes/TFT_Ahri.dds' },
];

const S1_FALLBACK_TRAITS = [
  { name: '虚空', minUnits: [2, 4], desc: '被选中的虚空英雄们的普攻和技能会造成真实伤害。' },
  { name: '斗士', minUnits: [2, 4, 6], desc: '斗士获得额外最大生命值。' },
  { name: '潜行者', minUnits: [3, 6, 9], desc: '潜行者在战斗开始时跃向敌方后排，并获得暴击伤害加成。' },
  { name: '游侠', minUnits: [2, 4], desc: '游侠有概率在接下来的数秒内获得双倍攻速。' },
  { name: '机器人', minUnits: [1], desc: '机器人在开始战斗时就有满额的法力值。' },
  { name: '豪侠', minUnits: [3], desc: '在与另一名玩家的战斗环节结束时，随机提供 0-4 枚金币奖励。' },
  { name: '暗影', minUnits: [2], desc: '暗影英雄在战斗开始时诅咒一名敌人，将其生命值设置为 100。' },
  { name: '海克斯科技', minUnits: [2, 4], desc: '海克斯科技英雄的装备在战斗开始时被禁用，但会为周围友军提供额外攻速。' },
  { name: '恶魔', minUnits: [2, 4, 6], desc: '恶魔的普攻有概率燃烧目标法力值并转化为自身法力。' },
  { name: '贵族', minUnits: [3, 6], desc: '贵族获得护甲与魔抗，并治疗周围友军。' },
  { name: '法师', minUnits: [3, 6, 9], desc: '所有友军获得法术强度。' },
  { name: '剑士', minUnits: [3, 6, 9], desc: '剑士的普攻有概率触发额外攻击。' },
  { name: '极地', minUnits: [2, 4, 6], desc: '极地英雄的普攻有概率眩晕目标。' },
  { name: '帝国', minUnits: [2, 4], desc: '帝国英雄获得伤害加成。' },
  { name: '骑士', minUnits: [2, 4, 6], desc: '所有友军格挡来自普攻的伤害。' },
  { name: '护卫', minUnits: [2], desc: '护卫在战斗开始时为邻近友军提供护甲。' },
  { name: '狂野', minUnits: [2, 4], desc: '狂野英雄的普攻生成怒气，提升攻速。' },
  { name: '约德尔人', minUnits: [3, 6, 9], desc: '约德尔人有概率闪避攻击。' },
  { name: '元素使', minUnits: [3], desc: '元素使在战斗开始时召唤一个元素之灵。' },
  { name: '龙', minUnits: [2], desc: '龙免疫魔法伤害。' },
  { name: '忍者', minUnits: [1, 4], desc: '忍者获得额外攻击力与法术强度。' },
  { name: '换形师', minUnits: [3, 6], desc: '换形师在变形时获得额外最大生命值。' },
  { name: '枪手', minUnits: [2, 4, 6], desc: '枪手的攻击有概率额外攻击一名敌人。' },
  { name: '浪人', minUnits: [1], desc: '浪人在没有邻近友军时获得护盾。' },
];

const S1_SAMPLE_ITEMS = [
  '无尽之刃', '鬼索的狂暴之刃', '饮血剑', '狂徒铠甲', '巨龙之爪',
  '石像鬼石板甲', '棘刺背心', '救赎', '正义之手', '朔极之矛',
  '卢安娜的飓风', '夜之锋刃', '巨人杀手', '泰坦的坚决', '守护天使', '水银',
];

// ─────────────────────────────────────────────────────────────────────────────
// 基础工具
// ─────────────────────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

async function fetchJson(url, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'jcc-comp-workshop/1.0 (+https://github.com/)',
        accept: 'application/json,text/plain,*/*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error(`JSON 解析失败：${err.message}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'jcc-comp-workshop/1.0 (+https://github.com/)',
        accept: 'application/json,text/plain,*/*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function withRetry(fn, attempts = 2, delay = 1200) {
  return (async () => {
    let last;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (err) {
        last = err;
        if (i < attempts - 1) await sleep(delay);
      }
    }
    throw last;
  })();
}

function iconUrl(version, rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const p = rawPath.trim();
  if (!p || /^(none|null|undefined)$/i.test(p)) return '';
  let s = p.replace(/\\/g, '/').toLowerCase();
  if (!s.includes('/')) return '';
  s = s.replace(/\.(tex|dds)$/i, '.png');
  s = s.replace(/^\/+/, '');
  return `https://raw.communitydragon.org/${version}/game/${s}`;
}

function cleanText(value, max = 180) {
  if (!value) return '';
  return String(value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/@[^@\s]+@/g, '')
    .replace(/%i:[^%]+%/gi, '')
    .replace(/\{[a-f0-9]{6,}\}/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function makeId(prefix, seed, used) {
  const base = `${prefix}-${slug(seed) || 'x'}`;
  let id = base;
  let n = 2;
  while (used && used.has(id)) id = `${base}-${n++}`;
  if (used) used.add(id);
  return id;
}

function setNumberOf(set) {
  const n = Number(set?.number);
  if (Number.isFinite(n) && n > 0) return n;
  const m = String(set?.mutator || '').match(/TFTSet(\d+)/);
  return m ? Number(m[1]) : 0;
}

function standardSets(snapshot) {
  const source = snapshot?.setData && typeof snapshot.setData === 'object'
    ? snapshot.setData
    : snapshot?.sets && typeof snapshot.sets === 'object'
      ? snapshot.sets
      : {};
  return Object.values(source).filter((set) => {
    if (!set || !Array.isArray(set.champions)) return false;
    return /^TFTSet\d+$/.test(String(set.mutator || '')) || Number(set.number) > 0;
  });
}

function findSet(snapshot, number) {
  return standardSets(snapshot).find((set) => setNumberOf(set) === Number(number)) || null;
}

function assignTierStyles(tiers) {
  const arr = tiers
    .map((t, i) => ({ minUnits: Number(t.minUnits), style: Number(t.style) || 0, order: i }))
    .filter((t) => Number.isFinite(t.minUnits) && t.minUnits > 0)
    .sort((a, b) => a.minUnits - b.minUnits);
  const seen = new Map();
  for (const t of arr) {
    if (!seen.has(t.minUnits)) seen.set(t.minUnits, t);
    else if (t.style > (seen.get(t.minUnits).style || 0)) seen.set(t.minUnits, t);
  }
  const list = [...seen.values()].sort((a, b) => a.minUnits - b.minUnits);
  const known = new Set([1, 3, 4, 5, 6]);
  return list.map((t, i) => {
    let style = t.style;
    if (style === 2) style = 3;
    if (style >= 7) style = 5;
    if (!known.has(style)) {
      const palette = list.length <= 1
        ? [t.minUnits <= 1 ? 6 : 1]
        : list.length === 2
          ? [1, 4]
          : list.length === 3
            ? [1, 3, 4]
            : [1, 3, 4, 5];
      style = palette[Math.min(i, palette.length - 1)];
    }
    return { minUnits: t.minUnits, style };
  });
}

function extractTiers(raw) {
  let source = [];
  if (Array.isArray(raw?.tiers)) source = raw.tiers;
  else if (Array.isArray(raw?.effects)) source = raw.effects;
  return assignTierStyles(source);
}

// ─────────────────────────────────────────────────────────────────────────────
// 赛季数据清洗
// ─────────────────────────────────────────────────────────────────────────────

function processChampions(rawSet, version, seasonId) {
  const used = new Set();
  const result = [];
  const rawChampions = Array.isArray(rawSet.champions) ? rawSet.champions : [];

  for (const champ of rawChampions) {
    if (!champ || !champ.name) continue;
    const cost = Number(champ.cost);
    if (!Number.isFinite(cost) || cost < 1 || cost > JCC_COST_MAX) continue;
    const name = String(champ.name).trim();
    if (!name || /^tft_/i.test(name)) continue;
    if (/训练假人|目标假人|假人|木桩/.test(name)) continue;
    const traits = [...new Set((Array.isArray(champ.traits) ? champ.traits : [])
      .map((t) => String(t || '').trim())
      .filter(Boolean))];
    if (!traits.length) continue;
    if (traits.includes('峡谷野怪') || traits.includes('顶级掠食者')) continue;
    if (/魔沼蛙|暗影狼|苍蓝哨戒|绯红树怪|峡谷迅捷蟹|远古石甲虫|苍蓝雕纹魔像|绯红印记树怪|深红锋喙鸟|远古巨龙/.test(name)) continue;

    const rawKey = champ.apiName || champ.characterName || name;
    if (used.has(rawKey)) continue;
    used.add(rawKey);

    const avatar = iconUrl(version, champ.squareIcon || champ.icon || champ.tileIcon);
    const aliases = [...new Set([
      name,
      ...(COMMON_ALIASES[name] || []),
      champ.characterName && champ.characterName !== name ? String(champ.characterName) : '',
    ].filter(Boolean))];

    result.push({
      id: makeId(seasonId, rawKey, used),
      name,
      cost: Math.round(cost),
      traits,
      avatar,
      aliases,
    });
  }

  result.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return result;
}

function processTraits(rawSet, version, champions, seasonId) {
  const usedTraits = new Set();
  for (const champ of champions) for (const t of champ.traits) usedTraits.add(t);

  const byName = new Map();
  const rawTraits = Array.isArray(rawSet.traits) ? rawSet.traits : [];

  for (const trait of rawTraits) {
    if (!trait || !trait.name) continue;
    const name = String(trait.name).trim();
    if (!name || !usedTraits.has(name)) continue;
    const tiers = extractTiers(trait);
    const next = {
      id: `trait-${slug(trait.apiName || name) || 'x'}`,
      name,
      icon: iconUrl(version, trait.icon),
      desc: cleanText(trait.desc, 220),
      tiers: tiers.length ? tiers : [{ minUnits: 1, style: 6 }],
    };
    if (!byName.has(name)) {
      byName.set(name, next);
    } else {
      const prev = byName.get(name);
      if ((next.tiers?.length || 0) > (prev.tiers?.length || 0)) {
        prev.tiers = next.tiers;
        if (!prev.icon && next.icon) prev.icon = next.icon;
        if (!prev.desc && next.desc) prev.desc = next.desc;
      }
    }
  }

  // 为缺失的羁绊补一个兜底档位，保证计算引擎可用
  for (const name of usedTraits) {
    if (!byName.has(name)) {
      byName.set(name, {
        id: `trait-${slug(name) || 'x'}`,
        name,
        icon: '',
        desc: '',
        tiers: [{ minUnits: 1, style: 6 }],
      });
    }
  }

  return [...byName.values()];
}

function buildRawTraitIndex(rawSet) {
  const byApi = new Map();
  const byName = new Map();
  for (const trait of Array.isArray(rawSet.traits) ? rawSet.traits : []) {
    if (!trait || !trait.name) continue;
    if (trait.apiName) byApi.set(String(trait.apiName), trait);
    byName.set(String(trait.name), trait);
  }
  return { byApi, byName };
}

function resolveGrantTrait(item, rawIndex, traitByName) {
  const assoc = Array.isArray(item.associatedTraits) ? item.associatedTraits : [];
  for (const api of assoc) {
    const raw = rawIndex.byApi.get(String(api)) || rawIndex.byName.get(String(api));
    if (raw && traitByName.has(String(raw.name))) return String(raw.name);
  }
  const descMatch = String(item.desc || '').match(/获得【(.+?)】羁绊/);
  if (descMatch && traitByName.has(descMatch[1])) return descMatch[1];
  const nameMatch = String(item.name || '').match(/^(.+?)纹章$/);
  if (nameMatch && traitByName.has(nameMatch[1])) return nameMatch[1];
  return null;
}

function extractStandardItems(snapshot, version) {
  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item || item.isAugment) continue;
    const name = String(item.name || '').trim();
    if (!name || /^tft_/i.test(name)) continue;
    const icon = String(item.icon || '').toLowerCase();
    const isStandardPath = icon.includes('/item_icons/standard/') || icon.includes('/icons/items/hexcore/');
    if (!isStandardPath) continue;
    if (!Array.isArray(item.composition) || item.composition.length !== 2) continue;
    if (/冠冕|光明|炫彩|福佑|之傲|金铲铲|金锅铲|金锅锅|纹章/.test(name)) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    result.push({
      id: `item-${slug(item.apiName || name) || 'x'}`,
      name,
      icon: iconUrl(version, item.icon),
      type: 'completed',
      grantTrait: null,
      desc: cleanText(item.desc, 140),
    });
  }
  result.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return result;
}

function processItems(snapshot, rawSet, version, traits, standardFallback = []) {
  const traitByName = new Map(traits.map((t) => [t.name, t]));
  const rawIndex = buildRawTraitIndex(rawSet);
  const items = [];
  const usedIds = new Set();
  const seenCompleted = new Set();
  const seenEmblemTrait = new Set();

  for (const item of Array.isArray(snapshot?.items) ? snapshot.items : []) {
    if (!item || item.isAugment) continue;
    const name = String(item.name || '').trim();
    if (!name || /^tft_/i.test(name)) continue;
    const icon = iconUrl(version, item.icon);
    const grantTrait = resolveGrantTrait(item, rawIndex, traitByName);

    if (grantTrait) {
      if (/变出|幻影|随机|纹章之书|冠冕/.test(name)) continue;
      if (seenEmblemTrait.has(grantTrait)) continue;
      seenEmblemTrait.add(grantTrait);
      items.push({
        id: makeId('emblem', item.apiName || grantTrait, usedIds),
        name,
        icon,
        type: 'emblem',
        grantTrait,
        desc: cleanText(item.desc, 140) || `携带者获得【${grantTrait}】羁绊。`,
      });
      continue;
    }

    const iconPath = String(item.icon || '').toLowerCase();
    const isStandardPath = iconPath.includes('/item_icons/standard/') || iconPath.includes('/icons/items/hexcore/');
    if (!isStandardPath || !Array.isArray(item.composition) || item.composition.length !== 2) continue;
    if (/冠冕|光明|炫彩|福佑|之傲|金铲铲|金锅铲|金锅锅|纹章/.test(name)) continue;
    if (seenCompleted.has(name)) continue;
    seenCompleted.add(name);
    items.push({
      id: makeId('item', item.apiName || name, usedIds),
      name,
      icon,
      type: 'completed',
      grantTrait: null,
      desc: cleanText(item.desc, 140),
    });
  }

  // 某些版本官方物品字段会调整；若成装过少，用一份稳定的成装池补齐
  const completedCount = items.filter((i) => i.type === 'completed').length;
  if (completedCount < 5 && Array.isArray(standardFallback)) {
    for (const fallback of standardFallback) {
      if (seenCompleted.has(fallback.name)) continue;
      seenCompleted.add(fallback.name);
      items.push({ ...fallback, id: makeId('item', fallback.id || fallback.name, usedIds) });
    }
  }

  items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'zh-Hans-CN') : a.type === 'completed' ? -1 : 1));
  return items;
}

// ─────────────────────────────────────────────────────────────────────────────
// S1 时空裂痕（金铲铲经典示例）
// ─────────────────────────────────────────────────────────────────────────────

function makeS1Trait(name, minUnits, desc, icon = '') {
  return {
    id: `s1-trait-${slug(name) || 'x'}`,
    name,
    icon,
    desc,
    tiers: assignTierStyles(minUnits.map((m) => ({ minUnits: m, style: 0 }))),
  };
}

function buildS1Fallback(standardItems, standardVersion) {
  const champs = S1_FALLBACK_CHAMPIONS.map((c, i) => ({
    id: `s1-${slug(c.name) || `c${i}`}`,
    name: c.name,
    cost: c.cost,
    traits: c.traits,
    avatar: iconUrl(SET1_VERSION, c.icon),
    aliases: [...new Set([c.name, c.title, ...(S1_ALIASES[c.name] || []), ...(COMMON_ALIASES[c.name] || [])])],
  }));
  const fallbackTraitIcons = {
    '虚空': 'ASSETS/UX/TraitIcons/Trait_Icon_Void.dds',
    '斗士': 'ASSETS/UX/TraitIcons/Trait_Icon_Brawler.dds',
    '潜行者': 'ASSETS/UX/TraitIcons/Trait_Icon_Assassin.dds',
    '游侠': 'ASSETS/UX/TraitIcons/Trait_Icon_Ranger.dds',
    '机器人': 'ASSETS/UX/TraitIcons/Trait_Icon_Robot.dds',
    '豪侠': 'ASSETS/UX/TraitIcons/Trait_Icon_Pirate.dds',
    '暗影': 'ASSETS/UX/TraitIcons/Trait_Icon_Phantom.dds',
    '海克斯科技': 'ASSETS/UX/TraitIcons/Trait_Icon_Hextech.dds',
    '恶魔': 'ASSETS/UX/TraitIcons/Trait_Icon_Demon.dds',
    '贵族': 'ASSETS/UX/TraitIcons/Trait_Icon_Noble.dds',
    '法师': 'ASSETS/UX/TraitIcons/Trait_Icon_Sorcerer.dds',
    '剑士': 'ASSETS/UX/TraitIcons/Trait_Icon_Blademaster.dds',
    '极地': 'ASSETS/UX/TraitIcons/Trait_Icon_Glacial.dds',
    '帝国': 'ASSETS/UX/TraitIcons/Trait_Icon_Imperial.dds',
    '骑士': 'ASSETS/UX/TraitIcons/Trait_Icon_Knight.dds',
    '护卫': 'ASSETS/UX/TraitIcons/Trait_Icon_Guardian.dds',
    '狂野': 'ASSETS/UX/TraitIcons/Trait_Icon_Wild.dds',
    '约德尔人': 'ASSETS/UX/TraitIcons/Trait_Icon_Yordle.dds',
    '元素使': 'ASSETS/UX/TraitIcons/Trait_Icon_Elementalist.dds',
    '龙': 'ASSETS/UX/TraitIcons/Trait_Icon_Dragon.dds',
    '忍者': 'ASSETS/UX/TraitIcons/Trait_Icon_Ninja.dds',
    '换形师': 'ASSETS/UX/TraitIcons/Trait_Icon_Shapeshifter.dds',
    '枪手': 'ASSETS/UX/TraitIcons/Trait_Icon_Gunslinger.dds',
    '浪人': 'ASSETS/UX/TraitIcons/Trait_Icon_Exile.dds',
  };
  const traits = S1_FALLBACK_TRAITS.map((t) =>
    makeS1Trait(t.name, t.minUnits, t.desc, iconUrl(SET1_VERSION, fallbackTraitIcons[t.name] || ''))
  );
  return { champs, traits, items: standardItems, standardVersion };
}

function buildS1FromOldData(oldSet, standardItems, standardVersion) {
  const champs = [];
  const usedChampIds = new Set();
  for (const raw of Array.isArray(oldSet.champions) ? oldSet.champions : []) {
    if (!raw || !raw.name) continue;
    const cost = Number(raw.cost);
    if (!Number.isFinite(cost) || cost < 1 || cost > JCC_COST_MAX) continue;
    const title = String(raw.name).trim();
    const name = S1_NAME_MAP[title] || title;
    const rawTraits = Array.isArray(raw.traits) ? raw.traits : [];
    const traits = [...new Set(rawTraits.map((t) => S1_TRAIT_RENAME[t] || t).filter(Boolean))];
    if (!traits.length) continue;
    const iconPath = String(raw.icon || raw.squareIcon || '');
    const base = iconPath.split('/').pop().replace(/\.dds$/i, '').replace(/\.tft_set1_.*$/i, '');
    const seed = base || `s1-${name}`;
    champs.push({
      id: makeId('s1', seed, usedChampIds),
      name,
      cost: Math.round(cost),
      traits,
      avatar: iconUrl(SET1_VERSION, iconPath),
      aliases: [...new Set([name, title, ...(S1_ALIASES[name] || []), ...(COMMON_ALIASES[name] || [])])],
    });
  }
  champs.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hans-CN'));

  const traitByName = new Map();
  for (const raw of Array.isArray(oldSet.traits) ? oldSet.traits : []) {
    if (!raw || !raw.name) continue;
    const name = S1_TRAIT_RENAME[raw.name] || raw.name;
    const tiers = extractTiers(raw);
    const next = makeS1Trait(name, tiers.map((t) => t.minUnits), cleanText(raw.desc, 220), iconUrl(SET1_VERSION, raw.icon));
    // 旧数据没有 style，按档位重新分配
    next.tiers = assignTierStyles(tiers.map((t) => ({ minUnits: t.minUnits, style: 0 })));
    if (!traitByName.has(name)) traitByName.set(name, next);
    else {
      const prev = traitByName.get(name);
      if ((next.tiers?.length || 0) > (prev.tiers?.length || 0)) prev.tiers = next.tiers;
      if (!prev.icon && next.icon) prev.icon = next.icon;
      if (!prev.desc && next.desc) prev.desc = next.desc;
    }
  }
  const usedTraitNames = new Set(champs.flatMap((c) => c.traits));
  for (const name of usedTraitNames) {
    if (!traitByName.has(name)) {
      const fallback = S1_FALLBACK_TRAITS.find((t) => t.name === name);
      traitByName.set(name, makeS1Trait(name, fallback?.minUnits || [1], fallback?.desc || ''));
    }
  }
  return { champs, traits: [...traitByName.values()], items: standardItems, standardVersion };
}

function buildS1Items(baseItems, traits) {
  const items = [...baseItems];
  const usedIds = new Set(items.map((i) => i.id));
  const required = S1_SAMPLE_ITEMS;
  for (const name of required) {
    if (items.some((i) => i.type === 'completed' && i.name === name)) continue;
    items.push({
      id: makeId('s1-item', name, usedIds),
      name,
      icon: '',
      type: 'completed',
      grantTrait: null,
      desc: '',
    });
  }
  const traitNames = new Set(traits.map((t) => t.name));
  for (const trait of traits) {
    if (!traitNames.has(trait.name)) continue;
    items.push({
      id: makeId('s1-emblem', trait.name, usedIds),
      name: `${trait.name}纹章`,
      icon: trait.icon,
      type: 'emblem',
      grantTrait: trait.name,
      desc: `携带者获得【${trait.name}】羁绊。`,
    });
  }
  return items;
}

function buildS1Comp(champs, items) {
  const champByName = new Map();
  for (const c of champs) {
    champByName.set(c.name, c);
    for (const alias of c.aliases || []) if (!champByName.has(alias)) champByName.set(alias, c);
  }
  const itemByName = new Map();
  for (const item of items) if (item.type === 'completed' && !itemByName.has(item.name)) itemByName.set(item.name, item);

  const layout = [
    { name: '卡莎', slot: 14, star: 3, items: ['无尽之刃', '鬼索的狂暴之刃', '饮血剑'] },
    { name: '卡兹克', slot: 15, star: 2, items: ['夜之锋刃'] },
    { name: '派克', slot: 16, star: 2, items: ['无尽之刃', '正义之手'] },
    { name: '千珏', slot: 17, star: 2, items: ['朔极之矛', '卢安娜的飓风'] },
    { name: '科加斯', slot: 7, star: 2, items: ['狂徒铠甲', '巨龙之爪', '石像鬼石板甲'] },
    { name: '雷克塞', slot: 8, star: 2, items: ['棘刺背心'] },
    { name: '蔚', slot: 9, star: 2, items: ['救赎'] },
    { name: '布里茨', slot: 10, star: 2, items: [] },
  ];

  const units = [];
  for (const row of layout) {
    const champ = champByName.get(row.name);
    if (!champ) continue;
    const itemIds = row.items
      .map((name) => itemByName.get(name)?.id)
      .filter(Boolean)
      .slice(0, 3);
    units.push({ slot: row.slot, champId: champ.id, star: row.star, items: itemIds });
  }
  units.sort((a, b) => a.slot - b.slot);
  const now = new Date().toISOString();
  return {
    id: 's1-void-douci',
    name: '虚空斗刺',
    description: '8人口标准成型：卡莎主C（无尽 / 羊刀 / 饮血），大虫子主坦，千珏补第二游侠。伊芙琳是图鉴中的可替换位：换下千珏会变成 4 潜行者 / 1 游侠。',
    units,
    createdAt: now,
    updatedAt: now,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 主流程
// ─────────────────────────────────────────────────────────────────────────────

async function loadSnapshot(version) {
  const url = version === 'latest' ? LATEST_URL : `https://raw.communitydragon.org/${version}/cdragon/tft/zh_cn.json`;
  return withRetry(() => fetchJson(url), 2, 1500);
}

/**
 * 支持手动指定历史赛季与版本号：
 *   node scripts/fetch_seasons.mjs --history "10:14.3,11:14.8,12:14.17"
 *   node scripts/fetch_seasons.mjs --history "13:15.4,12:14.17"
 */
function parseHistoryOverride(argv) {
  const index = argv.indexOf('--history');
  if (index === -1) return null;
  const spec = argv[index + 1];
  if (!spec || spec.startsWith('--')) {
    throw new Error('--history 需要一个参数，例如 --history "10:14.3,11:14.8,12:14.17"');
  }
  const entries = spec
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(\d+)(?::([0-9a-zA-Z._-]+))?$/);
      if (!match) throw new Error(`无法识别的历史赛季参数：${part}`);
      const number = Number(match[1]);
      const fallback = HISTORICAL.find((item) => item.number === number);
      return {
        number,
        version: match[2] || fallback?.version || '',
        fallbacks: [],
      };
    })
    .filter((entry) => entry.version);
  if (!entries.length) throw new Error('--history 中没有有效的赛季版本');
  return entries;
}

function readExistingSeasons() {
  try {
    if (!fs.existsSync(OUT_FILE)) return [];
    const code = fs.readFileSync(OUT_FILE, 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { timeout: 3000 });
    const seasons = sandbox.window?.DEFAULT_DATA?.seasons;
    return Array.isArray(seasons) ? seasons : [];
  } catch (err) {
    console.warn(`  读取旧数据失败（将忽略）：${err.message}`);
    return [];
  }
}

function seasonMeta(number, sourceVersion, isLatest, isPrevious) {
  const known = KNOWN_SET_NAMES[number];
  const tag = `S${number}`;
  let name;
  let subtitle;
  if (isLatest) {
    name = '云顶最新';
    subtitle = '云顶之弈 · 最新官方数据';
  } else if (isPrevious) {
    name = '云顶上一赛季';
    subtitle = '云顶之弈 · 上一赛季官方数据';
  } else {
    name = known || `第 ${number} 赛季`;
    subtitle = `云顶之弈 · ${sourceVersion} 官方数据`;
  }
  return {
    id: `s${number}`,
    tag,
    name,
    subtitle,
    sourceVersion,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 金铲铲官方资料库（JCC）—— 当 CDragon 的 cdragon/tft 落后于国服新赛季时兜底
// ─────────────────────────────────────────────────────────────────────────────

function jccStyleFromColor(color) {
  const n = Number(color);
  if (n === 1) return 1; // 青铜
  if (n === 2) return 3; // 白银
  if (n === 3) return 4; // 黄金
  if (n === 4) return 5; // 炫彩
  if (n >= 5) return 6; // 独特
  return 0;
}

function jccTraitNames(champ) {
  const names = new Set();
  for (const group of [champ?.$trait_data, champ?.$race_data, champ?.$job_data]) {
    for (const trait of asArray(group)) {
      const name = trait?.name || trait?.$origin_contact_data?.[0]?.name;
      if (name) names.add(String(name).trim());
    }
  }
  return [...names].filter(Boolean);
}

async function detectJccLatest() {
  const text = await withRetry(() => fetchText(JCC_BASIC_CONFIG_URL), 2, 1200);
  const idMatch = text.match(/var\s+id\s*=\s*['"](Mode(\d+)_S(\d+))['"]/);
  const modeMatch = text.match(/var\s+mode\s*=\s*['"](\d+)['"]/);
  const seasonMatch = text.match(/var\s+season\s*=\s*['"]S(\d+)['"]/);
  const mode = Number(idMatch?.[2] || modeMatch?.[1]);
  const season = Number(idMatch?.[3] || seasonMatch?.[1]);
  if (!mode || !season) throw new Error('无法从 basicConfig.js 识别当前金铲铲模式 / 赛季');
  const id = idMatch?.[1] || `Mode${mode}_S${season}`;
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nameMatch = text.match(new RegExp(`id:\\s*["']${escapedId}["'][\\s\\S]{0,900}?name:\\s*["']([^"']+)["']`));
  return {
    id,
    mode,
    season,
    name: nameMatch?.[1] || '最新赛季',
  };
}

let jccFrameworkApi = null;

async function loadJccFramework() {
  if (jccFrameworkApi) return jccFrameworkApi;
  const code = await withRetry(() => fetchText(JCC_FRAMEWORK_URL, 180000), 2, 1500);
  const noop = () => {};
  const store = new Map();
  const windowStub = {
    location: { href: 'https://jcc.qq.com/', protocol: 'https:', host: 'jcc.qq.com' },
    navigator: { userAgent: 'jcc-comp-workshop/1.0' },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    sessionStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  };
  const documentStub = {
    cookie: '',
    createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop, remove: noop }),
    head: { appendChild: noop },
    body: { appendChild: noop },
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    documentElement: { style: {} },
  };
  const sandbox = {
    window: windowStub,
    document: documentStub,
    navigator: { userAgent: 'jcc-comp-workshop/1.0' },
    location: windowStub.location,
    console: { log: noop, warn: noop, error: noop, info: noop, debug: noop },
    fetch,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    atob: globalThis.atob,
    btoa: globalThis.btoa,
    module: { exports: {} },
    exports: {},
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.window.fetch = fetch;
  sandbox.window.console = sandbox.console;
  vm.runInNewContext(code, sandbox, { timeout: 30000 });
  const api = sandbox.module?.exports || sandbox.window?.JCCFrameworkChina || sandbox.JCCFrameworkChina;
  if (!api || typeof api.getModeLib !== 'function') {
    throw new Error('JCCFrameworkChina 加载失败（未找到 getModeLib）');
  }
  jccFrameworkApi = api;
  return api;
}

function processJccTraits(rawTraits, usedNames) {
  const usedIds = new Set();
  const byName = new Map();

  for (const raw of asArray(rawTraits)) {
    if (!raw || !raw.name) continue;
    const name = String(raw.name).trim();
    if (!name || !usedNames.has(name)) continue;
    const levels = asArray(raw.level_list).length
      ? raw.level_list
      : asArray(raw.$origin_contact_data);
    const tiers = assignTierStyles(
      levels
        .map((level) => ({
          minUnits: Number(level.count != null ? level.count : level.num),
          style: jccStyleFromColor(level.color),
        }))
        .filter((tier) => tier.minUnits > 0)
    );
    const next = {
      id: makeId('jcc-trait', raw.$key_id || raw.id || name, usedIds),
      name,
      icon: String(raw.picture || ''),
      desc: cleanText(raw.prefix || raw.realDesc || raw.desc2 || '', 220),
      tiers: tiers.length ? tiers : [{ minUnits: 1, style: 6 }],
    };
    if (!byName.has(name)) {
      byName.set(name, next);
    } else {
      const prev = byName.get(name);
      if ((next.tiers?.length || 0) > (prev.tiers?.length || 0)) {
        prev.tiers = next.tiers;
        if (!prev.icon && next.icon) prev.icon = next.icon;
        if (!prev.desc && next.desc) prev.desc = next.desc;
      }
    }
  }

  for (const name of usedNames) {
    if (byName.has(name)) continue;
    byName.set(name, {
      id: makeId('jcc-trait', name, usedIds),
      name,
      icon: '',
      desc: '',
      tiers: [{ minUnits: 1, style: 6 }],
    });
  }

  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
}

function processJccChampions(rawChess, seasonId) {
  const unique = [];
  const seen = new Set();
  for (const raw of asArray(rawChess)) {
    if (!raw || raw.$chess_type !== 'hero') continue;
    const name = String(raw.name || '').trim();
    const cost = Number(raw.price);
    if (!name || !Number.isFinite(cost) || cost < 1 || cost > JCC_COST_MAX) continue;
    const traits = jccTraitNames(raw);
    if (!traits.length) continue;
    const signature = `${name}|${cost}|${traits.slice().sort().join(',')}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    unique.push({ raw, name, cost, traits });
  }

  const byName = new Map();
  for (const item of unique) {
    if (!byName.has(item.name)) byName.set(item.name, []);
    byName.get(item.name).push(item);
  }

  // 同名但羁绊不同的条目（例如 S19 的阿卡丽 K/DA / 真实伤害）保留为不同形态
  for (const [name, group] of byName) {
    if (group.length === 1) {
      group[0].displayName = name;
      continue;
    }
    let common = new Set(group[0].traits);
    for (const item of group.slice(1)) {
      common = new Set([...common].filter((trait) => item.traits.includes(trait)));
    }
    group.forEach((item, index) => {
      const distinct = item.traits.find((trait) => !common.has(trait)) || `形态${index + 1}`;
      item.displayName = `${name}（${distinct}）`;
    });
  }

  const usedIds = new Set();
  const champions = unique.map((item) => {
    const raw = item.raw;
    const id = makeId(`s${seasonId}`, `${item.name}-${raw.$key_id || raw.id || ''}`, usedIds);
    return {
      id,
      name: item.displayName,
      cost: item.cost,
      traits: item.traits,
      avatar: String(raw.picture || raw.picture_small || ''),
      aliases: [...new Set([
        item.name,
        item.displayName,
        ...(COMMON_ALIASES[item.name] || []),
      ].filter(Boolean))],
    };
  });

  champions.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return champions;
}

function processJccItems(rawEquip, rawTraits, traits) {
  const traitNames = new Set(traits.map((trait) => trait.name));
  const traitKeyToName = new Map();
  for (const raw of asArray(rawTraits)) {
    if (!raw || !raw.name) continue;
    for (const key of [raw.$key_id, raw.id, raw.checkId]) {
      if (key != null) traitKeyToName.set(String(key), String(raw.name));
    }
  }

  const usedIds = new Set();
  const seenCompleted = new Set();
  const seenEmblem = new Set();
  const items = [];

  for (const raw of asArray(rawEquip)) {
    if (!raw || !raw.name) continue;
    const name = String(raw.name).trim();
    const icon = String(raw.picture || '');
    const desc = cleanText([raw.basicDesc, raw.desc].filter(Boolean).join(' '), 140);

    if (raw.type === '成型装备') {
      if (seenCompleted.has(name)) continue;
      seenCompleted.add(name);
      items.push({
        id: makeId('jcc-item', raw.id || name, usedIds),
        name,
        icon,
        type: 'completed',
        grantTrait: null,
        desc,
      });
      continue;
    }

    if (raw.type === '转职纹章') {
      let grantTrait = traitKeyToName.get(String(raw.fetterID || '')) || '';
      if (!grantTrait) {
        const match = name.match(/^(.+?)纹章$/);
        if (match && traitNames.has(match[1])) grantTrait = match[1];
      }
      if (!grantTrait || !traitNames.has(grantTrait) || seenEmblem.has(grantTrait)) continue;
      seenEmblem.add(grantTrait);
      items.push({
        id: makeId('jcc-emblem', raw.id || grantTrait, usedIds),
        name,
        icon,
        type: 'emblem',
        grantTrait,
        desc: desc || `携带者获得【${grantTrait}】羁绊。`,
      });
    }
  }

  items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'zh-Hans-CN') : a.type === 'completed' ? -1 : 1));
  return items;
}

function processJccSummons(rawChess, rawTraits, seasonId) {
  const usedIds = new Set();
  const picked = new Map();
  for (const raw of asArray(rawChess)) {
    if (!raw || !JCC_SUMMON_META[raw.name]) continue;
    if (!picked.has(raw.name)) picked.set(raw.name, raw);
  }
  const summons = [...picked.entries()].map(([rawName, raw]) => {
    const meta = JCC_SUMMON_META[rawName];
    const name = meta.name || rawName;
    return {
      id: makeId(`s${seasonId}-summon`, name, usedIds),
      name,
      officialName: meta.officialName || rawName,
      cost: Number(raw.price) || 0,
      sourceTrait: meta.sourceTrait,
      hint: meta.hint || meta.sourceTrait,
      avatar: String(raw.picture || ''),
      aliases: [...new Set([name, rawName, ...(meta.aliases || [])])],
      desc: meta.desc || '',
    };
  });

  const seaTrait = asArray(rawTraits).find((trait) => trait && trait.name === '海之歌');
  const seaIcon = String(seaTrait?.picture || '');
  for (const meta of JCC_SEA_INSTRUMENTS) {
    summons.push({
      id: makeId(`s${seasonId}-summon`, meta.name, usedIds),
      name: meta.name,
      officialName: meta.name,
      cost: 0,
      sourceTrait: meta.sourceTrait,
      hint: meta.hint,
      avatar: seaIcon,
      aliases: [...new Set([meta.name, ...(meta.aliases || [])])],
      desc: meta.desc,
    });
  }

  summons.sort((a, b) => a.sourceTrait.localeCompare(b.sourceTrait, 'zh-Hans-CN') || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return summons;
}

function buildJccSeason(latest, result) {
  const rawChess = result?.[0];
  const rawTraits = result?.[1];
  const rawEquip = result?.[2];
  if (!Array.isArray(rawChess) || !Array.isArray(rawTraits) || !Array.isArray(rawEquip)) {
    throw new Error('JCC 数据格式异常（期望 chess / trait / equip 三个数组）');
  }

  const sample = rawChess.find((c) => c && c.setid) || rawTraits.find((t) => t && t.setid) || {};
  const setId = Number(sample.setid || latest.mode || 0);
  const dataSeason = Number(sample.season || latest.season || 0);
  const version = String(sample.version || rawTraits.find((t) => t && t.version)?.version || 'latest');
  if (!setId) throw new Error('无法识别 JCC 赛季编号');

  const champions = processJccChampions(rawChess, setId);
  const usedTraitNames = new Set(champions.flatMap((champ) => champ.traits));
  const traits = processJccTraits(rawTraits, usedTraitNames);
  const items = processJccItems(rawEquip, rawTraits, traits);
  const summons = processJccSummons(rawChess, rawTraits, setId);
  if (!champions.length || !traits.length) {
    throw new Error('JCC 数据清洗后为空');
  }

  const meta = {
    id: `s${setId}`,
    tag: `S${setId}`,
    name: latest.name || '最新赛季',
    subtitle: `金铲铲官方 · ${version}-S${dataSeason}（Mode${latest.mode}）`,
    sourceVersion: `${version}-S${dataSeason}`,
  };

  return {
    ...meta,
    source: 'jcc-official',
    champions,
    traits,
    items,
    summons,
    comps: [],
  };
}

async function fetchJccSeason() {
  const latest = await detectJccLatest();
  const api = await loadJccFramework();
  const lib = api.getModeLib(String(latest.mode), String(latest.season));
  if (!lib || typeof lib.getModeGameData !== 'function') {
    throw new Error(`JCCFrameworkChina 没有 Mode${latest.mode}S${latest.season} 数据`);
  }
  const result = await lib.getModeGameData({ arrNameData: ['chess', 'trait', 'equip'] });
  const season = buildJccSeason(latest, result);
  return { latest, season };
}

function auditSnapshot(label, snapshot) {
  const all = Object.values(snapshot?.setData || {});
  console.log(`\n--- ${label} setData 全部 ${all.length} 条 ---`);
  for (const set of all) {
    console.log(
      `${String(set.number).padStart(3)}  ${String(set.name || '').padEnd(12)}  ${String(set.mutator || '').padEnd(28)}  ${(set.champions || []).length} 弈子 / ${(set.traits || []).length} 羁绊`
    );
  }
}

function collectCdragonSets(snapshots) {
  const byMutator = new Map();
  for (const { env, snapshot } of snapshots) {
    for (const set of standardSets(snapshot)) {
      const mutator = String(set.mutator || '');
      if (!mutator) continue;
      const candidate = { set, env, snapshot, number: setNumberOf(set) };
      const prev = byMutator.get(mutator);
      // 同一个赛季优先用 latest（PBE 资产路径偶尔会先于 latest 变化）
      if (!prev || (prev.env === 'pbe' && env === 'latest')) {
        byMutator.set(mutator, candidate);
      }
    }
  }
  return [...byMutator.values()]
    .filter((item) => item.number > 0)
    .sort((a, b) => b.number - a.number || a.set.name.localeCompare(b.set.name, 'zh-Hans-CN'));
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const args = new Set(process.argv.slice(2));
  // 默认只同步并输出当前金铲铲 S19；--with-legacy 才抓取 CommunityDragon / 历史赛季 / S1 示例
  const withLegacy = args.has('--with-legacy') || args.has('--history') || args.has('--audit');
  const skipHistory = args.has('--no-history') || !withLegacy;
  const skipJcc = args.has('--no-jcc');
  const audit = args.has('--audit');
  let historyEntries;
  try {
    historyEntries = parseHistoryOverride(process.argv) || HISTORICAL;
  } catch (err) {
    console.error(`参数错误：${err.message}`);
    process.exitCode = 1;
    return;
  }

  console.log('\n=== 金铲铲 · 阵容工坊 数据同步 ===\n');
  const existing = readExistingSeasons();
  const report = {
    generatedAt: new Date().toISOString(),
    results: [],
    warnings: [],
  };

  // 先准备一份稳定的成装池，供 S1 示例与部分异常赛季兜底
  let standardFallback = [];
  let standardFallbackVersion = '14.17';
  const fetched = [];

  // 历史赛季
  if (!skipHistory) {
    for (const entry of historyEntries) {
      const versions = [entry.version, ...entry.fallbacks];
      let found = null;
      let lastError = '';
      for (const version of versions) {
        try {
          console.log(`· 拉取 S${entry.number}  ${version} …`);
          const snapshot = await loadSnapshot(version);
          const set = findSet(snapshot, entry.number);
          if (!set) {
            lastError = `版本 ${version} 中未找到 S${entry.number}`;
            console.warn(`  ! ${lastError}`);
            continue;
          }
          found = { snapshot, set, version };
          if (!standardFallback.length) {
            standardFallback = extractStandardItems(snapshot, version);
            standardFallbackVersion = version;
          }
          break;
        } catch (err) {
          lastError = `${version}: ${err.message}`;
          console.warn(`  ! ${lastError}`);
        }
      }
      if (!found) {
        report.warnings.push(`S${entry.number} 历史数据拉取失败（${lastError}），将保留旧数据或占位。`);
        report.results.push({ id: `s${entry.number}`, number: entry.number, status: 'failed', error: lastError });
        continue;
      }
      fetched.push({ kind: 'history', number: entry.number, ...found, entry });
    }
  }

  // 最新赛季：同时检查 latest 与 pbe，自动取编号最高的标准赛季（仅 --with-legacy）
  const cdragonSnapshots = [];
  if (withLegacy) {
    for (const env of ['latest', 'pbe']) {
      try {
        console.log(`· 拉取 CommunityDragon ${env} …`);
        const snapshot = await loadSnapshot(env);
        cdragonSnapshots.push({ env, snapshot });
        if (audit) auditSnapshot(env, snapshot);
      } catch (err) {
        report.warnings.push(`CommunityDragon ${env} 拉取失败：${err.message}`);
        console.warn(`  ! ${env} 拉取失败：${err.message}`);
      }
    }

    if (cdragonSnapshots.length) {
      const combined = collectCdragonSets(cdragonSnapshots);
      const latestSets = combined.slice(0, 2);
      for (let i = 0; i < latestSets.length; i++) {
        const item = latestSets[i];
        console.log(`  · 自动识别最新赛季：${item.env} / ${item.set.mutator} (#${item.number})`);
        fetched.push({
          kind: 'latest',
          set: item.set,
          version: item.env,
          snapshot: item.snapshot,
          isLatest: i === 0,
          env: item.env,
        });
      }
    }

    // 如果最新快照可用但没有拿到成装池，则从最新快照提取
    if (!standardFallback.length && cdragonSnapshots.length) {
      standardFallback = extractStandardItems(cdragonSnapshots[0].snapshot, cdragonSnapshots[0].env);
      standardFallbackVersion = cdragonSnapshots[0].env;
    }
  }

  // 处理抓取到的赛季
  const seasons = [];
  for (const item of fetched) {
    const { set, version } = item;
    const number = item.number || setNumberOf(set);
    const isLatest = item.kind === 'latest' && item.isLatest;
    const isPrevious = item.kind === 'latest' && !item.isLatest;
    const meta = seasonMeta(number, version, isLatest, isPrevious);
    const champions = processChampions(set, version, meta.id);
    const traits = processTraits(set, version, champions, meta.id);
    const items = processItems(item.snapshot, set, version, traits, standardFallback);
    const completed = items.filter((i) => i.type === 'completed').length;
    const emblems = items.filter((i) => i.type === 'emblem').length;

    if (!champions.length || !traits.length) {
      report.warnings.push(`${meta.tag} 数据清洗后为空，跳过。`);
      report.results.push({ ...meta, status: 'empty', champions: champions.length, traits: traits.length });
      continue;
    }

    const season = {
      ...meta,
      source: 'communitydragon',
      champions,
      traits,
      items,
      comps: [],
    };
    seasons.push(season);
    report.results.push({
      id: meta.id,
      tag: meta.tag,
      name: meta.name,
      version,
      status: 'ok',
      champions: champions.length,
      traits: traits.length,
      items: items.length,
      completed,
      emblems,
    });
    console.log(`  ✓ ${meta.tag} ${meta.name}  ${version}  ${champions.length} 弈子 / ${traits.length} 羁绊 / ${completed} 成装 / ${emblems} 纹章`);
  }

  // 金铲铲官方最新赛季：CDragon 尚未发布新赛季时，从 JCCFrameworkChina 兜底
  if (!skipJcc) {
    try {
      console.log('\n· 拉取金铲铲官方最新赛季（basicConfig + JCCFrameworkChina）…');
      const jcc = await fetchJccSeason();
      const jccSeason = jcc.season;
      const similar = seasons.findIndex((season) => season.id === jccSeason.id);
      if (similar >= 0) {
        report.warnings.push(`CommunityDragon 也包含 ${jccSeason.tag}，已用金铲铲官方数据替换。`);
        seasons.splice(similar, 1);
      }
      seasons.push(jccSeason);
      const completed = jccSeason.items.filter((item) => item.type === 'completed').length;
      const emblems = jccSeason.items.filter((item) => item.type === 'emblem').length;
      report.results.push({
        id: jccSeason.id,
        tag: jccSeason.tag,
        name: jccSeason.name,
        version: jccSeason.sourceVersion,
        status: 'ok',
        source: 'jcc-official',
        mode: jcc.latest.mode,
        season: jcc.latest.season,
        champions: jccSeason.champions.length,
        traits: jccSeason.traits.length,
        items: jccSeason.items.length,
        summons: jccSeason.summons.length,
        completed,
        emblems,
      });
      console.log(`  ✓ ${jccSeason.tag} ${jccSeason.name}  ${jccSeason.sourceVersion}  ${jccSeason.champions.length} 弈子 / ${jccSeason.traits.length} 羁绊 / ${jccSeason.summons.length} 召唤物 / ${completed} 成装 / ${emblems} 纹章`);
    } catch (err) {
      report.warnings.push(`金铲铲官方最新赛季拉取失败：${err.message}，将保留旧数据。`);
      console.warn(`  ! 金铲铲官方最新赛季拉取失败：${err.message}`);
    }
  }

  // 拉取旧版 S1 数据（用于真实头像与羁绊图标，仅 --with-legacy）
  if (withLegacy) {
  let oldSet1 = null;
  try {
    console.log(`\n· 拉取 S1 时空裂痕参考数据  ${SET1_VERSION} …`);
    const oldSnapshot = await loadSnapshot(SET1_VERSION);
    oldSet1 = oldSnapshot?.sets?.['1'] || oldSnapshot?.sets?.[1] || null;
    if (!oldSet1 || !Array.isArray(oldSet1.champions) || !oldSet1.champions.length) {
      oldSet1 = null;
      console.warn('  ! 旧版 S1 数据为空，将使用内置兜底图鉴。');
    } else {
      console.log(`  ✓ S1 参考数据：${oldSet1.champions.length} 弈子 / ${oldSet1.traits?.length || 0} 羁绊`);
    }
  } catch (err) {
    console.warn(`  ! S1 参考数据拉取失败：${err.message}，将使用内置兜底图鉴。`);
    report.warnings.push(`S1 参考数据拉取失败：${err.message}，已使用内置兜底图鉴。`);
  }

  // 构建 S1 示例赛季
  const s1Base = oldSet1
    ? buildS1FromOldData(oldSet1, standardFallback, standardFallbackVersion)
    : buildS1Fallback(standardFallback, standardFallbackVersion);
  const s1Items = buildS1Items(s1Base.items, s1Base.traits);
  const s1Comp = buildS1Comp(s1Base.champs, s1Items);
  const s1 = {
    id: 's1-spacetime',
    tag: 'S1',
    name: '时空裂痕',
    subtitle: '金铲铲经典 · 虚空斗刺示例',
    source: 'golden-spatula-demo',
    sourceVersion: SET1_VERSION,
    champions: s1Base.champs,
    traits: s1Base.traits,
    items: s1Items,
    summons: [],
    comps: s1Comp.units.length ? [s1Comp] : [],
  };
  seasons.unshift(s1);
  report.results.unshift({
    id: s1.id,
    tag: s1.tag,
    name: s1.name,
    version: SET1_VERSION,
    status: 'ok',
    champions: s1.champions.length,
    traits: s1.traits.length,
    items: s1.items.length,
    completed: s1.items.filter((i) => i.type === 'completed').length,
    emblems: s1.items.filter((i) => i.type === 'emblem').length,
    comps: s1.comps.length,
  });
  console.log(`  ✓ S1 时空裂痕  ${s1.champions.length} 弈子 / ${s1.traits.length} 羁绊 / ${s1.items.length} 装备 / ${s1.comps.length} 示例阵容`);
  }

  // 失败赛季：保留旧数据兜底
  const presentIds = new Set(seasons.map((s) => s.id));
  if (withLegacy) {
    for (const old of existing) {
      if (!old || !old.id || presentIds.has(old.id)) continue;
      if (!Array.isArray(old.champions) || !Array.isArray(old.traits)) continue;
      seasons.push(old);
      presentIds.add(old.id);
      report.warnings.push(`${old.tag || old.id} 本次未更新，已保留上一次的静态数据。`);
      console.log(`  ↺ 保留旧赛季 ${old.tag || old.id} ${old.name || ''}`);
    }
  } else if (!seasons.some((season) => season.tag === 'S19' || season.id === 's19')) {
    // 只保留当前 S19：S19 官方抓取失败时，回退到旧 S19，不恢复其他赛季
    const oldS19 = existing.find((season) => season && (season.tag === 'S19' || season.id === 's19'));
    if (oldS19 && Array.isArray(oldS19.champions) && Array.isArray(oldS19.traits)) {
      seasons.push(oldS19);
      presentIds.add(oldS19.id);
      report.warnings.push('S19 官方数据本次拉取失败，已保留上一次的 S19 静态数据。');
      console.log('  ↺ 保留旧 S19 数据');
    }
  }

  // Tab 顺序：S1 经典示例 → 最新 → 上一赛季 → 经典历史赛季
  const seasonOrder = (season) => {
    if (season.id === 's1-spacetime') return Number.POSITIVE_INFINITY;
    const n = Number(String(season.id).replace(/\D/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  seasons.sort((a, b) => seasonOrder(b) - seasonOrder(a));

  const s19Season = seasons.find((season) => season.tag === 'S19' || season.id === 's19');
  const defaultSeasonId = s19Season ? s19Season.id : (seasons[0] ? seasons[0].id : 's19');
  const data = {
    format: 'jcc-comp-data',
    version: 1,
    generatedAt: new Date().toISOString(),
    defaultSeasonId,
    source: withLegacy
      ? {
        name: 'CommunityDragon + 金铲铲官方资料库',
        latest: LATEST_URL,
        latestVersion: 'latest',
        set1: SET1_URL,
      }
      : {
        name: '金铲铲官方资料库',
        jcc: JCC_BASIC_CONFIG_URL,
      },
    seasons,
  };

  const nowText = new Date().toLocaleString('zh-CN', { hour12: false });
  const sourceText = withLegacy ? '金铲铲官方资料库 + CommunityDragon' : '金铲铲官方资料库';
  const output = `/* 金铲铲 · 阵容工坊 — 自动生成数据\n * 生成时间：${nowText}\n * 数据来源：${sourceText}\n * 重新同步：node scripts/fetch_seasons.mjs\n */\nwindow.DEFAULT_DATA = ${JSON.stringify(data, null, 2)};\n`;
  fs.writeFileSync(OUT_FILE, output, 'utf8');

  report.generatedAt = data.generatedAt;
  report.defaultSeasonId = data.defaultSeasonId;
  report.seasons = seasons.map((s) => ({
    id: s.id,
    tag: s.tag,
    name: s.name,
    champions: s.champions.length,
    traits: s.traits.length,
    items: s.items.length,
    comps: s.comps.length,
  }));
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2), 'utf8');

  const sizeKb = (fs.statSync(OUT_FILE).size / 1024).toFixed(1);
  console.log(`\n=== 完成 ===`);
  console.log(`输出：${path.relative(ROOT, OUT_FILE)}  (${sizeKb} KB)`);
  console.log(`报告：${path.relative(ROOT, REPORT_FILE)}`);
  if (report.warnings.length) {
    console.log('\n警告：');
    for (const w of report.warnings) console.log(`  - ${w}`);
  } else {
    console.log('所有赛季同步成功。');
  }
}

main().catch((err) => {
  console.error('\n同步失败：', err);
  process.exitCode = 1;
});
