# 灰烬防线 · Ashen Front

原创单机末日塔防。守住竖屏战场底部的防线，依靠自动射击和局内三选一构筑清理感染潮，带回资源整备下一次行动。

## 手机浏览器试玩

游戏以手机竖屏为主，桌面浏览器也可运行。启动开发预览需要 Node.js 22.12+ 和 pnpm。[Vite 环境要求](https://vite.dev/guide/)

```powershell
pnpm install
pnpm dev
```

手机和电脑连到同一网络后，用手机浏览器打开终端显示的 Network 地址。点「开始战斗」直接进入当前关卡，点「战役地图」切换关卡。对局中点屏幕边缘的按钮暂停、切换倍率或查看技能。桌面支持 Esc 暂停和 1、2、3 选择强化。

```powershell
pnpm build
pnpm preview --port 4173
```

生产构建位于 `dist/`，可由静态 HTTP 服务托管。依赖安装完成后，本地运行不需要互联网。存档保存在当前浏览器与地址对应的 LocalStorage 中，可在设置面板导出 JSON。

## 已实现

- 五个区域、30 个主线关卡、12 种普通感染体、3 种精英、6 种首领。每关 20 波，怪物随波数逐渐变强，首领在第 10、15、20 波登场。关卡支持生命星级、顺序解锁和通关奖励。
- 14 项原创技能，涵盖自动索敌、投射物、范围、贯穿、连锁、持续伤害、暴击、击退、减速和冰冻。敌人有元素抗性与行为差异。热能对减速目标、电弧对灼烧目标有额外伤害。
- 局内升级三选一，支持技能前置、等级、进阶和互斥强化。每局最多装备六项技能。
- 六个装备部位、五档品质、随机词条、强化、分解、三合一、镶嵌和拆卸。晶体支持部位约束和技能专属词条。
- 指挥等级、设施升级、涂装、行动成就与感染体图鉴。佣兵、机甲和反应核心以基地被动加成提供。资源来自游玩和成就。

## 工程结构

| 位置 | 用途 |
| --- | --- |
| `src/battle.js` | 按固定步长更新波次、敌人、技能、状态与胜负 |
| `src/arena.js` | PixiJS 8 渲染，优先 WebGL，720 × 1280 的固定设计坐标 |
| `src/data/` | JSON 关卡、敌人、技能、强化策略、成长与掉落属性 |
| `src/profile.js` | 本地存档、奖励、装备、晶体及设施结算 |
| `src/views.js` · `src/main.js` | HTML 界面、战斗 HUD、键鼠与触控交互 |
| `public/art/` · `tools/paint.py` · `tools/paint_combat.py` | 原创横幅、战场贴图、战斗精灵图集及其生成脚本 |

已打包资源随构建分发。安装 Python 和 Pillow 后，运行 `python tools/paint_combat.py` 可重新生成五张战场地图及战斗图集。运行 `python tools/paint.py` 会同时重新生成横幅和徽标。
运行 `python tools/paint_inventory.py` 可重新生成装备、晶体和设施插画，并从战斗图集导出感染体图鉴与哨兵涂装预览。

## 验证

```powershell
pnpm check:campaign
pnpm check:browser
```

浏览器脚本使用本机 Google Chrome 和正在运行的生产预览。默认连接 `http://127.0.0.1:4173/`，截图和日志输出到 `docs/playtest/`。可用 `ASHEN_TEST_URL` 与 `ASHEN_TEST_OUT` 覆盖。

[美术与试玩报告](docs/validation.md) · [浏览器运行日志](docs/playtest/run.json)
