# 金铲铲 · 阵容工坊

一个**零构建、纯静态**的金铲铲之战 / 云顶之弈阵容收集与编辑工具。打开网页即可使用，直接推送到 GitHub Pages 即可上线。

- 真实官方赛季数据：**S19 棱彩音乐盛典**（金铲铲官方资料库）、S18 云顶最新、S17 云顶上一赛季、S12 魔法大乱斗、S11 画之灵、S10 强音争霸
- 金铲铲经典示例：S1 时空裂痕「虚空斗刺」
- 真实弈子头像、羁绊图标与装备图标（金铲铲官方 + CommunityDragon）
- 支持 1–7 费（S19 的 7 费音乐总监 / 纳什男爵等）
- 4 × 7 错位尖顶六边形棋盘、拖拽换位、升星、装备 / 转职纹章
- 自动羁绊计算：同名弈子去重、纹章补羁绊、多档位匹配
- localStorage 实时存档；`defaultData.js` 更新后自动合并新赛季 / 新图鉴，同时保留本地阵容
- 全量 JSON 导入导出、重置默认数据
- 桌面端与移动端触控操作，图片加载失败自动降级为 SVG 文字徽章

---

## 1. 文件结构

```text
.
├── index.html                  # 页面与 Vue 模板
├── style.css                   # 深蓝暗黑 + 金色主题
├── app.js                      # Vue 3 应用、localStorage、导入导出
├── engine.js                   # 纯函数羁绊计算引擎（可单独测试）
├── data/
│   ├── defaultData.js          # 脚本生成的静态数据（网页运行时加载）
│   └── fetch-report.json       # 最近一次抓取结果报告
├── scripts/
│   ├── fetch_seasons.mjs       # 官方数据抓取 / 清洗 / 生成脚本
│   └── test_engine.mjs         # 羁绊计算引擎回归测试
├── .nojekyll                   # GitHub Pages 跳过 Jekyll
└── README.md
```

没有 `package.json`、没有 Vite / Webpack、没有打包步骤。Vue 3 通过 CDN 加载，其余全部是原生静态文件。

---

## 2. 三步部署到 GitHub Pages

1. **新建仓库并上传文件**  
   把本目录全部文件（含隐藏的 `.nojekyll`）推送到 GitHub 仓库的默认分支（通常为 `main`）。

2. **开启 Pages**  
   仓库页面 → `Settings` → `Pages` → `Build and deployment`：
   - Source 选择 `Deploy from a branch`
   - Branch 选择 `main`
   - Folder 选择 `/ (root)`
   - 点击 `Save`

3. **访问页面**  
   等待 1–2 分钟，访问 `https://<你的用户名>.github.io/<仓库名>/` 即可。  
   所有路径都是相对路径 `./`，不需要改任何配置。

> 如果图片加载失败但页面结构与徽章正常，通常是网络访问 CommunityDragon 受限；界面会自动显示费用色 SVG 文字徽章，不会出现裂图。

---

## 3. 本地打开 / 预览

直接双击 `index.html` 一般也能运行。更推荐起一个本地静态服务，避免浏览器对 `file://` 的限制：

```bash
# Python 3
python -m http.server 8080
# 然后打开 http://localhost:8080
```

```bash
# 或者 Node
npx serve .
```

---

## 4. 同步最新官方赛季数据

脚本只依赖 Node.js 18+（推荐 Node 20/22），不需要安装任何 npm 包。

```bash
node scripts/fetch_seasons.mjs
```

> **关于 S19 / 数据源编号**：CommunityDragon 的 `latest` 与 `pbe` 在本次同步时，`setData` 最高仍是 `TFTSet18`（没有 Set19）。国服当前「棱彩音乐盛典」在**金铲铲官方资料库**中标记为 `Mode19 / season S20`、`setid 19`、`19.19.1-S20`。脚本会自动读取官方 `basicConfig.js` 与 `JCCFrameworkChina`，把它作为 **S19 棱彩音乐盛典** 写入，不依赖硬编码的赛季编号。

脚本会：

1. 同时拉取 CommunityDragon 的 `latest` 与 `pbe`：
   - `https://raw.communitydragon.org/latest/cdragon/tft/zh_cn.json`
   - `https://raw.communitydragon.org/pbe/cdragon/tft/zh_cn.json`
   - 自动识别两者中编号最高的标准赛季（默认保留最新 + 上一赛季），不再硬编码“最新是第几赛季”
2. 拉取金铲铲官方最新赛季：
   - `https://jcc.qq.com/data-js/basicConfig.js` 识别当前 `mode / season / 赛季名`
   - `https://jcc.qq.com/act/JCCFramework/JCCFrameworkChina.umd.js` 调用 `getModeGameData`
   - 转换为本项目的赛季结构（S19：94 弈子 / 47 羁绊 / 39 成装 + 21 纹章）
3. 拉取历史赛季快照：
   - S12 魔法大乱斗：`14.17`（失败时自动尝试 `14.16 / 14.18 / 14.15 / 14.19`）
   - S11 画之灵：`14.8`（失败时尝试邻近版本）
   - S10 强音争霸：`14.3`（失败时尝试邻近版本，含 `13.24`）
4. 拉取 S1 参考头像与羁绊图标：`9.22`
5. 清洗数据：
   - 过滤训练假人、召唤物、野怪等非正式弈子，只保留 1–7 费且有羁绊的单位
   - 同一弈子的重复行自动去重；羁绊不同的同名形态（如 S19 阿卡丽）保留为不同选项
   - 提取羁绊档位 `minUnits` 与风格（青铜 / 白银 / 黄金 / 炫彩 / 独特）
   - 提取常规成装与转职纹章；纹章优先读取 `associatedTraits` / `fetterID`，再回退到「获得【X】羁绊」文本
   - CommunityDragon 的 `.tex` / `.dds` 路径统一转小写、后缀改为 `.png`，拼接为  
     `https://raw.communitydragon.org/<版本号>/game/<小写路径>`
   - 金铲铲官方数据直接使用其 `game.gtimg.cn` PNG 图标
6. 生成 `data/defaultData.js` 与 `data/fetch-report.json`

常用参数：

```bash
# 打印 latest / pbe 的全部 setData 赛季清单（number / name / mutator / 弈子数）
node scripts/fetch_seasons.mjs --audit

# 只同步最新赛季（CDragon latest/pbe + 金铲铲官方），跳过历史赛季
node scripts/fetch_seasons.mjs --no-history

# 跳过金铲铲官方资料库，只使用 CommunityDragon
node scripts/fetch_seasons.mjs --no-jcc

# 手动指定历史赛季与版本号：赛季编号:版本号
node scripts/fetch_seasons.mjs --history "10:14.3,11:14.8,12:14.17"

# 想加一个新赛季时，先确认版本号，再这样指定
node scripts/fetch_seasons.mjs --history "13:15.4,12:14.17"
```

如果某个历史版本请求失败，脚本会自动尝试邻近版本；仍失败时会**保留旧数据文件中同 ID 的赛季**，并在终端与 `data/fetch-report.json` 中告警。

### 调整赛季 / 版本

编辑 `scripts/fetch_seasons.mjs` 顶部的：

```js
const HISTORICAL = [
  { number: 12, name: '魔法大乱斗', version: '14.17', fallbacks: [...] },
  // 按同样格式添加新的历史赛季
];
```

最新快照默认取「编号最高的两个标准赛季」，分别标记为「最新赛季」和「上一赛季」。官方快照的赛季编号 / 命名可能随版本变化（例如特殊回归赛季），脚本按 `TFTSet<数字>` 自动识别，因此标签统一显示为「最新赛季 / 上一赛季」。

---

## 5. 使用说明

### 首页

- 上方 **赛季 Tab** 切换赛季，右侧 `＋ 新增赛季` 可新建空赛季或粘贴赛季 JSON。
- 搜索框支持阵容名、弈子名 / 别名、羁绊关键词，例如 `卡莎`、`大虫子`、`虚空`。
- 阵容卡片显示上场弈子头像、费用边框、装备小图标、自动计算的核心羁绊。
- 卡片右上角：复制阵容 / 删除阵容。

### 棋盘编辑

- 点击「进入编辑」后：
  - 从右侧 **弈子图鉴** 点击弈子，放置到当前选中的空格 / 首个空位；也可以直接拖到棋盘。
  - 拖拽棋盘上的弈子可移动或与目标格交换。
  - 点击棋盘弈子选中，快捷栏可 **升星 / 降星 / 移动 / 清空装备 / 移除**。
  - 选中弈子后，在 **装备库** 点击装备即可上装（最多 3 件）；也可拖拽装备到弈子身上。
  - 点击弈子下方已装装备图标即可卸下。
- 移动端没有原生 HTML5 拖拽时，可以用「移动」按钮进入点击换位模式。
- 弈子图鉴支持费用（1–5 费）、羁绊筛选与关键词搜索。
- 装备库分为 **常规成装** 与 **转职纹章**。

### 羁绊计算规则

底部羁绊面板实时计算：

1. **同名弈子不重复计算基础羁绊**：按弈子 ID 去重，同一弈子放两次不会让羁绊人数翻倍。
2. **转职纹章**：若装备带 `grantTrait` 且该弈子原本不具备该羁绊，人数 +1；本来就有该羁绊则不重复加。
3. 同一弈子重复携带同一纹章不叠加；同名弈子携带同纹章也只算一次。
4. 自动匹配已达到的最高档位；未激活灰色，已激活按 **青铜 → 白银 → 黄金 → 炫彩 / 独特** 着色。
5. 排序规则：**已激活优先 → 档位高 → 人数多**。

### 存档 / 同步

- 所有增删改**实时保存**在浏览器 `localStorage`（键名 `jcc-comp-workshop-v1`）。
- 顶栏「数据管理」：
  - **导出备份**：复制 JSON、下载 JSON、直接下载 `defaultData.js`
  - **导入 / 粘贴**：追加赛季或替换全部数据
  - **新增赛季**：新建空赛季或粘贴赛季 JSON
  - **重置为默认数据**：丢弃本地修改，重新读取 `data/defaultData.js`

把整理好的阵容同步到 GitHub Pages：

1. 在网页里点「数据管理」→「下载 defaultData.js」
2. 用它覆盖仓库里的 `data/defaultData.js`
3. `git add / commit / push`，等待 Pages 更新

> **自动合并规则**：当 `data/defaultData.js` 更新后再次打开页面，脚本会在初始化时把默认数据与 localStorage 合并：
> - `defaultData.js` 里**新增的赛季**会自动出现（例如这次新增的 S19）；
> - 同 ID 赛季的**图鉴（弈子 / 羁绊 / 装备）使用最新默认数据**；
> - 阵容按 ID 合并：默认预设阵容 + 你本地保存的阵容，**本地版本优先**，不会覆盖你已有的阵容；
> - 你主动删除过的预设阵容会记录在 `deletedCompIds`，更新后不会被重新加回来；
> - 合并结果会在页面加载后写回 localStorage。
>
> 如果想完全回到仓库里的最新默认数据，点「重置为默认数据」即可（会清除本地阵容与删除记录）。

---

## 6. 验证与测试

```bash
# 语法检查
node --check app.js
node --check engine.js
node --check data/defaultData.js

# 羁绊引擎回归测试（同名去重、纹章、多档位、排序）
node scripts/test_engine.mjs
```

当前测试应输出 `44 通过 / 0 失败`，并验证 S1 示例的：

```text
4 虚空 / 4 斗士 / 3 潜行者 / 2 游侠 / 1 机器人 / 1 豪侠
```

同步脚本会输出每个赛季的清洗结果；本次 S19 为 **94 弈子 / 47 羁绊 / 39 成装 + 21 转职纹章**，包含 7 费单位。

---

## 7. 关于 S1「虚空斗刺」示例

示例采用 8 人口标准构筑：

```text
卡莎、大虫子（科加斯）、螳螂（卡兹克）、挖掘机（雷克塞）、
蔚、机器人（布里茨）、派克、千珏
```

如果你把最后的 **千珏** 换成 **伊芙琳**，潜行者会变成 4 人、游侠会变成 1 人，无法得到原需求的 `3 潜行者 / 2 游侠`。因此示例保留真实虚空斗刺常用的千珏来补第二游侠；伊芙琳仍在弈子图鉴中，可随时替换。

---

## 8. 数据来源与说明

- [CommunityDragon](https://raw.communitydragon.org/)：《云顶之弈》简体中文数据包（S18 / S17 / S12 / S11 / S10）。
- 金铲铲官方资料库：`jcc.qq.com/data-js/basicConfig.js` + `JCCFrameworkChina.umd.js`（当前 S19「棱彩音乐盛典」），图标来自 `game.gtimg.cn`。
- 本次同步时 CDragon 的 `latest` / `pbe` `setData` 最高为 `TFTSet18`，尚未出现 Set19；脚本因此自动读取金铲铲官方资料库作为新赛季兜底。
- 金铲铲官方的 `Mode19 / S20`、`setid 19`、`19.19.1-S20` 在本项目中显示为 **S19 棱彩音乐盛典**，这是版本编号口径不同导致的差异。
- 图标版权归 Riot Games / 腾讯所有；本项目仅用于阵容整理与学习交流。
- S1 时空裂痕为金铲铲经典玩法，羁绊命名按金铲铲习惯处理（如「海盗 → 豪侠」「刺客 → 潜行者」）。
- 最新数据会随官方版本变化；如果遇到新赛季字段调整，脚本会尽量回退到稳定的成装池并保留旧赛季数据。CDragon 更新 Set19 后，重复的赛季会被金铲铲官方数据优先替换。
