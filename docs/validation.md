# 灰烬防线 · 美术与试玩验收

## 场景目标

以「边境检查站」验证 720 × 1280 战斗视角。防线固定在纵坐标 1042，敌群从上边进入，炮台放在防线后方。视线沿路面中央推进，路肩用废弃车辆、路标和杂物建立空间层次。土黄与余火橙标识前线工事，偏绿与偏蓝用于感染体和冷却效果。战斗 HUD 置于上下边缘，升级选择暂停战场。

战斗资源替换采用斜俯视、暖色顶光和深色轮廓。路面用低对比度纹理，环境细节集中在路肩。普通感染体用体型和四肢区分，精英增加地面环，首领用更宽的肩部和胸部标记。战场保持 720 × 1280，炮台以 (360, 1080) 为旋转轴。[战斗构图目标](playtest/target-combat.jpg) · [替换前实机基线](playtest/battle-before-assets.jpg)

参考了三款作品的官方实机截图。借鉴暖色光源下的空间叠层、边缘照明下的通道阅读，以及感染者的轮廓和队伍密度。[Yet Another Zombie Survivors](https://store.steampowered.com/app/2163330/) · [Alien Swarm: Reactive Drop](https://store.steampowered.com/app/563560/) · [Death Road to Canada](https://store.steampowered.com/app/252610/)

## 资产来源

| 资产 | 内容与来源 |
| --- | --- |
| `checkpoint.webp`、`briefing-2.webp` 至 `briefing-5.webp` | 1440 × 800 横幅。原创检查站、管廊、洪水、通信塔与隔离舱，由本地 Pillow 脚本绘制 |
| `sector-1.webp` 至 `sector-5.webp` | 720 × 1280 原创战场底图。五区分别用封锁工事、管线和地轨、排水栅、天线机柜与隔离舱区分 |
| `combat.webp` 和 `combat.json` | 本地脚本 `tools/paint_combat.py` 生成的原创透明图集。12 种普通感染体、3 种精英、6 种首领各有八帧行走，固定 112 × 112 帧与中心轴，动画随纵向位移推进。另有炮台底座、旋转炮身、动态涂装和接地阴影 |
| `emblem.png` | 原创盾形图标，由同一脚本绘制 |
| 实时技能特效 | 由 PixiJS Graphics 绘制。炮台后坐与枪口闪光由开火事件触发 |
| 音效与 UI 图标 | Web Audio 本地合成，Lucide Static 提供通用交互图标，许可证为 ISC |

首关实机检查发现压缩到实际画布尺寸后，路面的云状明暗纹理显得突出。复核压低了纹理幅度，再接入四区地图。角色位移与关卡坐标使用原有战斗数据。

## 验收范围

- 生产构建通过。桌面 1440 × 900 验证首关进入、Esc 暂停与恢复、按键三选一、首领、胜利结算、装备入库和镶嵌、领取成就及刷新恢复。移动触控模拟 390 × 844 验证进入、失败、重试与退出。失败测试使用仅解锁末关的初始装备存档。
- 固定种子模拟检查三条使用设施和掉落装备的成长路线，均完成 30 关。额外 60 次首关和 60 次零成长末关验证了开局可完成与末关成长需求。
- 画面检查覆盖战役首页、对局 HUD、技能选择、结算和手机尺寸。五个区域分别从战役页进场绘制首波，并检查地图请求成功。图集检查覆盖全部 21 种感染体、168 个透明行走帧和五张地图的尺寸。完整动效审美、长期数值体验和真机兼容性仍需后续试玩。
- 首关构图、轮廓与比例、色彩与光影、材质与空间层次、HUD 与分辨率适配均达到本轮切片验收标准（4/5）。连帧确认了步态、炮口反馈、弹道和伤害数字在实际战斗中的可读性（4/5）。连帧以默认 1× 速度点击开始战斗，桌面视口 1440 × 900，种子 24048936。[首关实机连帧](playtest/motion-combat.jpg)
- 本轮浏览器日志保留视口、运行种子、真实输入、入场耗时和资源错误。无头 Chrome 桌面入场 146 ms，60 帧采样的帧间隔中位数为 6.1 ms，P95 为 11.1 ms。真机性能需单独测量。

[桌面战役](playtest/campaign-desktop.jpg) · [战斗](playtest/battle-desktop.jpg) · [三选一](playtest/upgrade-desktop.jpg) · [首领](playtest/boss-desktop.jpg) · [桌面胜利](playtest/victory-desktop.jpg) · [移动端战斗](playtest/battle-mobile.jpg) · [移动端失败](playtest/defeat-mobile.jpg)

[外围封锁区](playtest/sector-1.jpg) · [灰港工业带](playtest/sector-2.jpg) · [沉没街区](playtest/sector-3.jpg) · [失联通信岭](playtest/sector-4.jpg) · [永夜隔离区](playtest/sector-5.jpg)

[原始测试日志](playtest/run.json)

## 前线终端界面改版

沿用检查站的斜俯视战场。战役页以区域插画和出战按钮为视觉焦点，枪灰与旧钢色用于信息面板，余火橙用于选中和确认，青绿用于资源和成长。战斗中波次、速度和暂停位于场地上沿，防线生命和经验位于下沿。桌面把任务与技能信息放到画布两侧，手机将技能缩成图标并把基地导航移到屏幕下沿。

装备按六个部位绘制，用磨损钢板、侧向高光和橙色识别条对应战场素材。五档晶体使用不同切面、晶簇和品质色。仓库、详情、镶嵌预览和掉落结算共用同一套图。新增六张基地设施图，三款哨兵涂装和 21 个感染体图鉴使用现有战斗图集。全部界面插画由本地 `tools/paint_inventory.py` 生成或提取。出战简报与区域缩略图使用同一套原始区域插画。

- 对照改版前的桌面和手机帧复查出战入口、关卡标签、战场可见面积和 HUD。桌面首关验证使用同一运行种子和 2× 倍速。复查中修正了生产构建里的区域背景图路径、手机出战按钮宽度和晶体库存位置。[桌面基线](playtest/ui-before/campaign-desktop.jpg) · [改版后桌面](playtest/ui-after/campaign-desktop.jpg) · [改版后手机](playtest/ui-after/campaign-mobile.jpg)
- 检查桌面与手机的武备插画、品质辨识、选项和结算可读性。战役构图、界面风格、图标辨识、HUD 和布局适配均达本轮标准（4/5）。角色、地图与战斗动作沿用原有资产和规则，画布仍是 720 × 1280。[战斗](playtest/ui-after/battle-desktop.jpg) · [技能三选一](playtest/ui-after/upgrade-desktop.jpg) · [胜利结算](playtest/ui-after/victory-desktop.jpg) · [基地](playtest/ui-after/facilities-desktop.jpg) · [图鉴](playtest/ui-after/archive-desktop.jpg)
- 生产试玩覆盖真实战斗掉落、装备、镶嵌、档案、存档恢复以及手机触控失败与重试。六部位、五档晶体同时展示使用测试存档，并按 820 × 1180、390 × 844、320 × 660 检查菜单宽度、切换预览、镶嵌、拆卸与焦点恢复。手机真机与其他浏览器尚无本轮数据。[六部位与五档晶体](playtest/ui-after/inventory-all-tiers.jpg) · [手机镶嵌](playtest/ui-after/item-mobile.jpg) · [运行日志](playtest/ui-after/run.json)

## 独立版与战车大厅

大厅以全屏战车为主视觉，底部导航使用道具插画，选区、关卡和首领资料收进战役地图。大厅素材 `public/art/hangar.webp` 由内置 ImageGen 基于原创概念图生成，使用明亮海岸高架、陶土红战车、青蓝天空与暖色石材的场景设定。大厅和战斗使用独立视角，战场保留俯视镜头与侧边技能栏。

在 Windows x64 上启动实际打包的 `AshenFront.exe`，按 F11 往返切换，点击战役地图切换锁定和已开放区域，升级基地，进入首关，暂停后退出，进入技能调试并换技能。通过游戏设置退出，再启动确认升级存档仍在。1600 × 1000 下记录首次启动约 2.85 秒，点击出战至 WebGL 可用约 0.51 秒。这是本机一次样本。[大厅](playtest/standalone/hangar.jpg) · [战役地图](playtest/standalone/campaign-map.jpg) · [战斗](playtest/standalone/battle.jpg) · [独立版日志](playtest/standalone/run.json)

## 手机网页竖屏版本

竖屏大厅使用针对手机重新构图的战车画面。主视觉缩在中部，顶部留给标识与资源，底部留给出战和导航。新素材 `public/art/hangar-portrait.webp` 由内置 ImageGen 基于横版战车原画生成，按同一辆陶土红战车和海岸高架重新构图。战役地图使用全屏路线，装备详情使用底部面板。战斗保持左侧工具、右侧技能竖列和底部生命条，画布保持 720 × 1280 的比例与坐标。

生产构建用 Chrome 触控模拟覆盖 320 × 660、390 × 844、430 × 932、768 × 1024 竖屏和 844 × 390 横屏。测了出战按钮与导航避让、已锁定区域、触控镶嵌、战斗暂停恢复、技能详情和强化三选一。局域网地址另测了真实 WebGL 首关进场。测试环境为 Chrome 触控模拟。[大厅](playtest/mobile-portrait/lobby-390.jpg) · [战役地图](playtest/mobile-portrait/map-390.jpg) · [战斗](playtest/mobile-portrait/battle-390.jpg) · [测试记录](playtest/mobile-portrait/run.json)

## 战役沙盘与部署画面

大厅用暖金色格线、铜色边框和可切关的立体沙盘。五座模型分别对应检查站、工业带、洪水闸、通信站和隔离实验室。模型与补给箱来自同一张原创带透明通道的 ImageGen 图集，经裁切和压缩生成 `tabletop-*.webp`。补给箱显示现有存档中的通关、50% 与 85% 防线生命星级。部署插画为原创工程师与履带哨兵场景。启动与进入战斗时显示加载状态，资源准备好后立即切换到实机。

[手机大厅](playtest/tabletop/lobby-390.jpg) · [沉没街区模型](playtest/tabletop/floodgate-390.jpg) · [加载画面](playtest/tabletop/deployment-390.jpg) · [测试记录](playtest/tabletop/run.json)

## 全局暖铜界面

大厅、战役地图、装备与镶嵌、基地和涂装、成就与感染体图鉴、设置、新兵手册、技能调试、战斗 HUD 和结算共用暖铜边框、金色主按钮和暖色仪表。装备、基地和档案的标题复用对应的工业、隔离与通信沙盘。装备稀有度、技能元素、生命和首领血条各自保留辨识色。战斗控件沿用右侧技能、左侧工具、底部生命条的布局。

[装备](playtest/workshop/equipment-viewport.jpg) · [基地](playtest/workshop/base-viewport.jpg) · [档案](playtest/workshop/archive-viewport.jpg) · [设置](playtest/workshop/settings.jpg) · [技能调试](playtest/workshop/lab-viewport.jpg) · [战术强化](playtest/workshop/upgrade.jpg) · [触控及桌面记录](playtest/workshop/run.json)

## 人形丧尸

沿用检查站斜俯视镜头。浅色脸和手保留人形辨识度，旧衣、护具和步态区分游荡、疾奔与重型丧尸。首领用铁链、偏重巨臂、冰壳和张开的双臂建立自己的轮廓。21 种丧尸和每种 8 帧动作由项目的 Pillow 脚本原创绘制，图鉴直接提取同一图集。原有敌人 ID、碰撞尺寸、能力、波次和数值供战斗及存档继续使用。

- 在生产构建的 390 × 844 Chrome 触控模拟中，用同一首关种子对照第 4 秒。首关的人形辨识、游荡与疾奔区分、血条和 HUD 可读性达到本轮目标。复查修正了疾奔者鞋尖与零号尸王手部的边缘余量。168 帧的可见像素均距图块边缘至少 2 像素。前后两次 60 帧采样的浏览器帧间隔 P95 分别为 6.2 和 6.3 毫秒，两个样本均无页面或加载错误。[改动前](playtest/zombies/before-390.jpg) · [改动后](playtest/zombies/after-390.jpg) · [战场情报](playtest/zombies/bestiary-390.jpg) · [全敌人预览](playtest/zombies/portraits.png)
- Windows 独立版在 1600 × 1000 下实际启动，出战进入 WebGL，并成功解码首关五张丧尸情报图片。手机实测使用浏览器触控模拟，尚无真机数据。[独立版日志](playtest/zombies/standalone.json)
- 30 关战役模拟与 14 项技能特效检查通过。完整浏览器回归覆盖桌面首关胜利、第 10、15、20 波首领，以及手机视口第 30 关失败、重试与退出，页面和资源错误均为零。桌面长跑在图集压缩和零号尸王手部边缘的最终微调前启动，最终图集另通过手机首关与 Windows 独立版复测。[浏览器回归日志](playtest/zombies/browser.json)

## 丧尸体型与尸群变体

参考《尸兄》系列动画呈现的变异跨度，以及 Valve 公布的特殊感染者分工。用单臂、双头、爬行姿势、护甲和外露器官区分走位与威胁。各敌人的动作由单独配置的头、躯干及四肢关节绘制，25 套原画仍沿用本项目的斜俯视镜头和现有配色。[《尸兄》第一季动画](https://www.youtube.com/watch?v=7L224f7GScI) · [Valve 特殊感染者介绍](https://store.steampowered.com/news/posts/?appids=550%2C22825&enddate=1263338550&feed=steam_community_announcements)

- 21 个战斗类型各有不同骨架比例、头部造型和动作。游荡与疾奔丧尸各有三套出场外观，按已有战斗种子决定，同一只丧尸在一局内使用同一套图。图鉴使用各类型代表造型。200 帧均在 112 × 112 图块内保留至少 2 像素边距。[彩色造型](playtest/zombie-variety/portraits.png) · [纯剪影](playtest/zombie-variety/silhouettes.png)
- 在 390 × 844 Chrome 触控模拟中，用种子 1050923446 启动生产构建。对比第 4 秒的旧版与新版，查看第 9 秒两波混合尸群，打开战场情报检查肖像。两种基础丧尸同时保留旧衣与步态的类别辨识，可从脸型、重心和肢体伸展分辨变体。Windows 独立版也实际加载新版图集和战场情报。[旧版首关](playtest/zombies/after-390.jpg) · [新版首关](playtest/zombie-variety/after-390.jpg) · [混合尸群](playtest/zombie-variety/horde-390.jpg) · [独立版日志](playtest/zombie-variety/standalone.json)
- 战役模拟、14 项技能特效和生产构建浏览器回归通过。桌面走完三次首领战并获胜，手机视口完成失败、重试及退出，两端均无页面或资源错误。手机端通过触控模拟验收。[第 20 波](playtest/zombie-variety/boss-desktop.jpg) · [浏览器日志](playtest/zombie-variety/browser.json)

## 动画美术统一

以用户提供的小尺寸青肤丧尸图为目标。战斗沿用现有的斜俯视与脚底轴心，用较大的头部和清晰眼白保留手机上的人脸辨识度。角色以温暖的左上主光、偏冷的暗部和低对比局部反光塑形。衣料和板甲用不同的褶皱、缝线和高光表达，保留各类型原有的体型和步态。

- 21 类丧尸的 25 套造型共 200 帧重绘，图鉴肖像从同一图集提取。哨兵三套服装同步更新战斗小人、角色立绘和头像。两种反应核心同样使用新的面光处理。全部素材在仓库内由 Pillow 生成，图集保留了透明边缘与现有动画索引。[角色和丧尸](playtest/animation-art/zombie-preview.png) · [角色页](playtest/animation-art/scout-390.jpg)
- 五区继续用本区色调。路面中轴增加柔光，边缘压暗并增加碎石，让团战中敌人与弹道可读。五张地区简报绘入对应区域的丧尸，战役地图的任务卡显示本关首领肖像。320 × 660、390 × 844 和 1440 × 900 三个浏览器视口通过任务卡资源与宽度检查。[任务卡](playtest/animation-art/mission-390.jpg) · [任务卡日志](playtest/animation-art/mission.json)
- 390 × 844 Chrome 触控模拟使用首关种子 1050923446。对照第 4 秒的旧版与新版，补拍第 9 秒尸群和丧尸情报。200 帧检查通过，显著不透明像素未接触各自图块边界。Windows 实际启动并打开任务卡、出战与丧尸情报。手机端使用模拟触控。[改动前](playtest/animation-art/before-390.jpg) · [改动后](playtest/animation-art/after-390.jpg) · [尸潮](playtest/animation-art/horde-390.jpg) · [Windows 验证](playtest/animation-art/standalone.json)
- 30 关战役模拟、角色与武备触控试玩及生产浏览器回归通过。桌面完成首关胜利与三次首领战，触控视口完成失败、重试与退出，五区均完成 WebGL 出战检查。浏览器日志无页面或资源错误。[浏览器全流程](playtest/animation-art/browser.json) · [角色与武备](playtest/animation-art/armory.json)
