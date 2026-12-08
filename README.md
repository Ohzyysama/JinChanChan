# 金铲铲 · 阵容工坊

一个**零构建、纯静态**的金铲铲之战 / 云顶之弈阵容收集与编辑工具。打开网页即可使用，直接推送到 GitHub Pages 即可上线。

- 真实官方赛季数据：**S19 棱彩音乐盛典**（金铲铲官方资料库）、S18 云顶最新、S17 云顶上一赛季、S12 魔法大乱斗、S11 画之灵、S10 强音争霸
- 金铲铲经典示例：S1 时空裂痕「虚空斗刺」
- 真实弈子头像、羁绊图标与装备图标（金铲铲官方 + CommunityDragon）
- 支持 1–7 费（S19 的 7 费音乐总监 / 纳什男爵等）
- 4 × 7 错位尖顶六边形棋盘、拖拽换位、升星、装备 / 转职纹章
- 自动羁绊计算：同名弈子去重、纹章补羁绊、多档位匹配
- 轻量 localStorage 存档（只存用户阵容 / 自定义赛季，不存基础图鉴）；实时自动保存 + 顶部状态提示
- GitHub 云同步：一键上传 / 拉取 `data/user_comps.json`，支持跨设备与防清缓存
- 全量 JSON 导入导出、重置默认数据
- 桌面端与移动端触控操作，图片加载失败自动降级为 SVG 文字徽章

---

## 1. 文件结构

```text
.
├── index.html                  # 页面与 Vue 模板
├── style.css                   # 深蓝暗黑 + 金色主题
├── app.js                      # Vue 3 应用、轻量 localStorage、GitHub 云同步、导入导出
├── engine.js                   # 纯函数羁绊计算引擎（可单独测试）
├── data/
│   ├── defaultData.js          # 脚本生成的静态数据（网页运行时加载）
│   ├── fetch-report.json       # 最近一次抓取结果报告
│   └── user_comps.json         # GitHub 云同步目标（用户阵容，轻量 JSON）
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
   - 转换为本项目的赛季结构（S19：96 弈子 / 49 羁绊 / 6 召唤物 / 39 成装 + 21 纹章）
3. 拉取历史赛季快照：
   - S12 魔法大乱斗：`14.17`（失败时自动尝试 `14.16 / 14.18 / 14.15 / 14.19`）
   - S11 画之灵：`14.8`（失败时尝试邻近版本）
   - S10 强音争霸：`14.3`（失败时尝试邻近版本，含 `13.24`）
4. 拉取 S1 参考头像与羁绊图标：`9.22`
5. 清洗数据：
   - 过滤训练假人、野怪、普通宠物等非正式弈子，只保留 1–7 费且有羁绊的单位；摇滚恶魔 / 海之歌的特殊召唤物单独写入 `summons`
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
  - **允许重复装备同名装备**，例如同一个弈子可以带 3 把无尽之刃。
  - 点击弈子下方已装装备图标即可卸下（重复装备会按索引逐个卸下）。
- **召唤物**：阵容编辑页有独立的「召唤物」面板。
  - 摇滚恶魔(3) 召唤 **剑魔**（官方名「地狱偶像」）；
  - 海之歌(3) 获得可放置的 **乐器**（架子鼓 / 手风琴 / 班卓琴 / 小号 / 小提琴）。
  - 召唤物不占 28 格棋盘、不计入羁绊人数，会显示在阵容卡片和阵容详情里，并随阵容一起保存 / 云同步。
- 移动端没有原生 HTML5 拖拽时，可以用「移动」按钮进入点击换位模式。
- 弈子图鉴支持费用（1–7 费）、羁绊筛选与关键词搜索。
- 装备库分为 **常规成装** 与 **转职纹章**。

### 羁绊计算规则

底部羁绊面板实时计算：

1. **同名弈子不重复计算基础羁绊**：按弈子 ID 去重，同一弈子放两次不会让羁绊人数翻倍。
2. **转职纹章**：若装备带 `grantTrait` 且该弈子原本不具备该羁绊，人数 +1；本来就有该羁绊则不重复加。
3. 同一弈子重复携带同一纹章不叠加；同名弈子携带同纹章也只算一次。
4. 自动匹配已达到的最高档位；未激活灰色，已激活按 **青铜 → 白银 → 黄金 → 炫彩 / 独特** 着色。
5. 排序规则：**已激活优先 → 档位高 → 人数多**。

### 存档 / 同步

- **基础图鉴只来自 `data/defaultData.js`**：弈子、羁绊、装备字典不会写进 `localStorage`。
- 浏览器只保存一个轻量的用户数据包（键名 `jcc_user_comps_v1`），里面只有：
  - 你新增 / 修改过的阵容；
  - 你自定义添加的赛季（含其图鉴增量）；
  - 你主动删除的预设阵容 ID（`deletedCompIds`）。
- **实时自动保存**：新建、改名、放置 / 移动 / 删除弈子、升星、装卸装备、复制 / 删除阵容等操作都会立即写入；另外监听 `beforeunload` / `pagehide` / 页面隐藏，防止关闭太快丢最后一次修改。
- 顶栏会显示 `✓ 已自动保存` / `保存中…` / `⚠ 保存失败` / `⚠ 仅内存` 状态。
- 如果浏览器禁用 localStorage（无痕模式、`file://`、空间不足等），顶部会出现明显提示，并给出 **导出备份** / **GitHub 云同步** 按钮；已能读取到的本地阵容仍会显示。
- 旧版整包存档 `jcc-comp-workshop-v1` 会自动迁移到新的轻量存储，迁移成功后删除旧键，释放空间。

> **旧版可能丢数据的原因**：旧实现把整包 `data`（约 274KB，包含全部基础图鉴）写入一个 localStorage key，并依赖 200ms 防抖保存；如果浏览器接近配额 / 禁用存储 / 关闭太快，最后一次修改可能没有写入，失败时也只有短暂 toast。页面启动时还会整包合并写回，存在默认数据覆盖本地状态的风险。现在改为轻量用户数据包 + 立即保存 + 关闭前 flush + 持久状态提示 + 读取失败时仍保留可读数据。
- 顶栏「数据管理」：
  - **导出备份**：复制 JSON、下载 JSON、下载用户阵容（云同步格式）、直接下载 `defaultData.js`
  - **导入 / 粘贴**：追加赛季或替换全部数据
  - **新增赛季**：新建空赛季或粘贴赛季 JSON
  - **重置为默认数据**：丢弃本地阵容与自定义赛季，重新读取 `data/defaultData.js`

#### GitHub 云同步（跨设备 / 防清缓存）

点顶栏 **☁️ 云同步** 打开设置：

- 填写 `GitHub 用户名`、`仓库名`、`分支`（默认 `main`）、`文件路径`（默认 `data/user_comps.json`）。
- 填写 Personal Access Token（建议 Fine-grained token，仅授予该仓库 **Contents: Read and write**）。
- 上传：调用 `PUT /repos/{owner}/{repo}/contents/{path}`，把轻量用户数据（通常几 KB）Commit 到仓库；不会上传 500KB 基础图鉴。
- 拉取：读取云端 `user_comps.json` 并合并到本地；手动拉取时云端同 ID 阵容优先，本地独有阵容保留。
- 页面加载时自动拉取公开云端阵容（默认开启，可在设置中关闭）；自动拉取只补充云端独有阵容，**不会覆盖本地同 ID 阵容**。
- Token 只保存在本浏览器 localStorage，不会写入导出的阵容文件；公开仓库的 `user_comps.json` 对所有人可见。
- 默认配置指向 `Ohzyysama/JinChanChan` 的 `main` 分支、`data/user_comps.json`；如仓库改名 / Fork，可在弹窗中修改。
- 仓库已预置一个空的 `data/user_comps.json`，首次自动拉取不会报 404；上传后会覆盖为你的用户阵容。

也可以继续使用「下载 defaultData.js」覆盖仓库文件的方式，把当前所有阵容（含基础图鉴）发布给所有访问者。两种方式可以并存。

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

当前测试应输出 `47 通过 / 0 失败`，并验证 S1 示例的：

```text
4 虚空 / 4 斗士 / 3 潜行者 / 2 游侠 / 1 机器人 / 1 豪侠
```

同步脚本会输出每个赛季的清洗结果；本次 S19 为 **96 弈子 / 49 羁绊 / 6 召唤物 / 39 成装 + 21 转职纹章**，包含 7 费单位。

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
