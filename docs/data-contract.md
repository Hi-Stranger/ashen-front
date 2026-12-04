# 数据契约

本页记录灰烬防线当前实现的字段、引用和单位。数值表见[战斗与养成数值对照](battle-and-progression-data-audit.md)。

## 配置与标识

| 来源 | 标识与引用 |
| --- | --- |
| [敌人](../src/data/enemies.json) | `id` 为字符串，在 `enemyById`、敌人图鉴 `seen`、关卡怪池及分裂子代 `splitInto` 中引用。敌人阶级 `rank` 为 `normal`、`elite`、`boss`。元素键为 `kinetic`（物理）、`fire`（热能）、`ice`（寒霜）、`shock`（电弧）、`wind`（动能）。 |
| [技能](../src/data/skills.json) | `id` 为字符串，通过 `skillById` 查询。`requires` 引用技能 ID，参与局内学习候选判断。装备宝石词条、校准与局内武器表也使用技能 ID。 |
| [战役](../src/data/campaign.json) | 区域键为字符串 `code`，保留前导零，例如 `"01"`。关卡键为从 1 开始的连续整数 `id`，当前为 1–30，扁平运行时下标为 `id - 1`。保存的 `cleared[id]`、礼包表及领取记录序列化为以关卡号码字符串为键的对象。 |
| [养成](../src/data/progression.json) | `slots` 的第一列是装备部位 ID，`affixes` 第一列是词条属性 ID，`upgrades` 第一列是研发项目 ID，`achievements` 第一列是成就 ID，`skins` 第一列是外观 ID。外观列表由 `appearances.js` 扩展。 |
| [战术](../src/data/tactics.json) | 顶层键为局内数值参数。补给 `reserves[].type` 为局内选项分支键，如 `repair`、`power`、`cooldown`。 |

现有 30 个关卡的运行时难度 ID 为 `normal`。旧档中的 `unlocked`、`cleared[id]` 和 `shop.levelPacks[id]` 属于普通主线，继续沿用原字段。普通出战和结算入口均校验关卡的 `difficulty`，结算在扣体力和发放奖励前拒绝未接通的难度。`danger` 是关卡配置中的刷怪节奏参数，生成器对值 1 与其余值采用两组间隔因子。关卡阶段的 `elite` 字段引用精英敌人。 [波次生成](../src/config.js) · [结算](../src/profile.js) · [礼包](../src/shop.js)

## 装备、宝石与词条

- 装备和宝石用字符串实例 `id` 区分，生成时优先使用 UUID。初始装备使用 `starter-<slot>`。使用实例 ID 建立配装和镶嵌引用。装备部位为 `head`、`chest`、`legs`、`arms`、`hands`、`feet`。宝石品质 0 生成时使用 `slot: null`，可以镶嵌在任一部位。包内过滤用 `universal` 表达通用部位。
- `quality` 为从 0 开始的整数索引。装备 0–4 依次为制式、精良、稀有、史诗、传说。宝石 0–6 依次为普通、精良、卓越、完美、传说、绝世、至尊。解析品质时按 `gem` 选择对应表。
- `equipped[slot]` 与 `reserve[slot]` 存装备实例 ID。装备 `sockets` 按孔位存宝石实例 ID，孔位下标为 0–4。旧装备的单孔 `socket` 在`sockets` 不是数组时读为第一个孔。带部位的宝石须匹配装备部位。
- 数值型装备词条用 `{ stat, value }`，当前属性键为 `power`、`health`、`crit`、`critDamage`、`cooldown`、`area`、`control`、`fire`、`ice`、`shock`、`wind`。宝石常规属性用相同结构，指定技能伤害用 `{ stat: 'power', skill, value }`。当前进阶宝石词条用 `{ trait, skill? }`，由运行时按词条 ID 和装配颗数执行效果。
- 洗练选择及同类锁定使用 `gemAffixKey`。进阶词条键为 `trait`，技能数值词条键为 `skill:<id>`，普通数值词条键为 `stat:<id>`。当前宝石生成只写一条主词条。读取时先筛除未知词条和无效的数值词条，无效品质回退到 0。筛选后只有一条有效词条时保留其原值。旧多词条格式优先取带正值的技能词条，其次取第一条；缺少有效词条时生成伤害词条。该分支的数值按现有品质表重算。
- 当前一键合成按品质和部位分组，装备每三件、宝石每五颗分别合成；通用宝石的合成产物仍为通用。宝石相同词条、品质、部位的锁定限制使用另一组键。一件装备的强化等级从 0 开始，上限为 `10 + quality × 5`；词条生效值为 `value × (1 + level × 0.20)`。

[装备和属性汇总](../src/profile.js) · [宝石词条](../src/gems.js) · [进阶词条 ID](../src/gem-traits.js) · [合成与洗练](../src/armory.js)

## 库存与领取记录

| 路径 | 当前键 |
| --- | --- |
| 档案顶层 | `scrap` 合金、`intel` 情报、`parts` 强化零件、`chips` 核心芯片 |
| `shop` 直接子键 | `coins` 金币、`diamonds` 钻石、`standardKeys` 普通钥匙、`brilliantKeys` 璀璨钥匙 |
| `shop.materials` | `regularReagent` 焕新试剂、`reagent` 万能焕新试剂、`blueprint` 装备图纸、`manual` 技能手册、`recruit` 招募令、`defense` 防线令符、`supplement` 强化补剂、`construction` 基建耗材、`powder` 基建熔粉、`weapon` 枪械图纸、`stamina` 体力道具、`forge` 锻造石 |
| 领取记录 | `supplyClaimed` 新兵补给，`claimed[]` 成就 ID，`shop.levelPacks[stageId]` 关卡礼包，`shop.diamondBonuses[offerId]` 钻石首次领取记录，`shop.daily.purchases[offerId]` 当日领取计数 |
| 宝箱计数 | `shop.streaks[chestId]` 以 `standard` 或 `brilliant` 为键。`shop.brilliantGemStreaks[quality]` 以宝石品质索引为键。`shop.daily.draws[chestId]` 记录对应宝箱的当日视频抽取次数。 |

库存使用整数件数，缺省的材料键按 0 读取。`shop.materials.stamina` 是领取后存入材料背包的补给数量。`shop.levelPackBought` 是第 15 关礼包的旧领取标记，两种记录任一成立即可判定已领。商店日期为设备本地日历的 `YYYY-MM-DD`，跨日刷新使用该日期比较。

日礼包每档独立计数。旧档的当日领取次数达到或超过现行上限时，当天判定为已领完，保留旧计数和已得库存。跨日按新上限领取，视频计入完整播放结束时的设备本地日期。商品及关卡礼包领取成功时，同一次写档保存资源与领取记录。写入失败时两者均保持原值，可再次领取。

[库存与礼包](../src/shop.js) · [档案](../src/profile.js) · [出击与成就](../src/main.js)

## 档案读取与写回

浏览器本地存储键为 `ashen-front-profile-v1`，值为 JSON 档案对象。读取时补齐缺失的已知字段，保留扩展字段，规范装备孔位、宝石主词条、解锁范围、枪械研发等级和速度。已存在的有效钱包余额随档案读回；`currencyResetReceived` 作为旧客户端兼容标记继续保存。新档钱包从 0 开始，初始合金为 250。未完成初始装备登记时，只有装备库存、已装备映射均为空且未领取新兵补给、没有胜场的档案会获得六件初始装备。初始装备登记、钱包兼容标记更新和旧孔位迁移可在加载时写回。战斗 `Battle` 实例、局内等级和局内技能表属于当前出击，结算时写回档案奖励与通关数据。 [档案加载和结算](../src/profile.js)

历史构建补验覆盖两种实际已生成的档案。`f4c9886` 的已镶嵌装备把 `socket` 转为首个孔位。`4140699` 的孔位数组、宝石锁定、两套配装及商城领取记录可直接读回。两种旧档都没有出战体力字段，首次迁移补为 30 点。旧版材料背包内的体力补给继续按件保存，可在新版使用。 [导出原件、输入和重载结果](validation.md#历史构建存档补验2026-12-04)

`rifleLevel` 是已激活的研发节点数。属性总览和新出战从该数量汇总当前配置。已激活第 8 个节点的档案自动获得校准后的步枪暴伤，不需要再次付费。续战沿用检查点内保存的出战属性。 [研发节点和汇总](../src/rifle-tree.js) · [续战快照](../src/battle.js)

普通主线网页档案可包含 `activeBattle`，结构为 `{ version: 1, id, stageId, skinId, snapshot }`。字段缺失表示没有待续战的记录。战场加载后建立检查点。战斗可见且进行中时约每 2 秒保存一次，并在暂停、打开局内总览、恢复、进入或完成三选一、页面隐藏和 `pagehide` 时保存。重新打开大厅后可以继续或放弃。恢复使用最近一次成功写入的状态，包括时间、波次、生命、刷怪进度、战场实体和状态、射击记录、出战属性、已选技能、待选卡牌和随机状态。处于选牌的对局恢复到同一组选项，暂停的对局在选择继续后恢复运行。

`recordBattle` 只接受 `won` 或 `lost` 终态，其他状态会在更改档案前报错。页面使用本局内存中的 `outcome` 控制同页重复触发。检查点相关写入按存储中的对局 ID 校验当前对局。已存档的胜局或败局将奖励与进度更新、按原规则扣费和清除检查点合并到一次档案写入，写入成功后才应用。结算写入失败时可以重试，随后成功保存的终态检查点也可在重开后用于结算。大厅放弃或主动退出须成功清除检查点，均无本局奖励及体力支出。写入失败会保留上次成功写入的状态。 [档案操作](../src/profile.js) · [战斗生命周期](../src/main.js)

跨标签页补验后，每次档案操作都先读取存储中的最新版本，再校验领取次数、资源和对局字段。浏览器允许使用 Web Locks API 时，同一存储分区的写入和重置依次执行。缺少 Web Locks 时，顺序写入仍会重新读取，两页同时写入存在竞争窗口。 [Web Locks 规范](https://www.w3.org/TR/web-locks/) · [档案事务](../src/profile.js)

普通主线检查点新增可选字符串 `owner`。旧检查点没有此字段也可继续。继续挑战从最新检查点加载，并给该次运行分配新的写入标识。保存、结算和退出都核对对局 ID 与写入标识。旧页面的请求失效后回到大厅，其他页面的商城领取仍可保留该对局。关闭页面时，排队中的保存取决于浏览器是否完成写入，恢复以最后一次成功的检查点为准。 [对局实现](../src/main.js) · [跨标签页验收](validation.md#跨标签页存档补验2026-12-04)

大厅续战提示打开时记下当前对局 ID 与写入标识。玩家选择继续或放弃时，在存档锁内校验这两个值。如果同一对局已由另一页接管，当前操作失效，原检查点保留，大厅根据最新档案重新显示续战提示。 [过期提示验收](validation.md#跨标签页续战提示补验2026-12-04)

`recordBattle` 返回本局 `stars`。胜利至少一星，剩余防线生命达到 50% 为两星，达到 85% 为三星，失败为零星。`cleared[stageId]` 继续记录历史最高星级，供大厅显示达成记录。工坊和核心校准的货币扣款先用 `scrap` 合金，差额由 `shop.coins` 金币按 1 比 1 补足。核心校准每缺 1 枚芯片可用 100 份通用技能手册替代。 [档案结算及扣费](../src/profile.js) · [核心校准](../src/armory.js)

体力余额为整数 `stamina`，`staminaUpdatedAt` 为本地 Unix 毫秒计时基准。缺少或无效的旧字段迁移为 30 点和当前时间，保留已有 `shop.materials.stamina` 道具数。低于 30 时每 600,000 毫秒恢复 1 点，到上限或超过上限时停止累计。时间回拨期间暂停自然恢复。消耗或使用材料前先计算自然恢复，使用一份材料增加 1 点，可超过 30。主线出战须至少 5 点，胜利结算扣 5 点，失败和主动退出免扣。胜利结算及材料使用要求档案写入成功后才应用本次更改。体力恢复依赖设备时钟。 [实现](../src/stamina.js) · [测试](../tools/check-stamina.mjs)

每次普通主线胜利在扣除 5 点体力的同一次档案写入中，将 `shop.materials.recruit` 增加 1，合并进已有商城库存。失败和主动退出均不发放。旧档缺少该物品时按 0 计算，已有数量继续读取。[战斗结算](../src/profile.js) · [结算检查](../tools/check-battle-settlement.mjs)

## 等级与单位

| 字段或参数 | 口径 |
| --- | --- |
| 档案角色等级 | 由档案累计 `xp` 推导，公式为 `1 + floor(xp / 95)`。结算获得的是档案经验。 |
| 核心校准等级 | `coreLevels[skillId]`，从 0 开始；支持的 ID 见 `coreSkills`，上限见 `coreLevelCap`。局内用它计算技能增益和校准里程碑。研发 `upgrades.core` 是独立项目。 |
| 局内战斗等级 | `Battle.level` 从 1 开始。击杀累积敌人模板经验，当前等级升级门槛为 `9 + (level - 1) × 5`，升级后扣除该门槛并更新下一级门槛。 |
| 局内技能等级 | `Battle.loadout[skillId].level` 随本局习得和选项升级变化，从 1 开始；常规升级上限读 `maxLevel`。`skills[].unlock` 是局内学习候选的战斗等级门槛。枪械研发 `rifleLevel` 是档案中的独立等级。 |
| 战斗时间 | `Battle.time`、技能 `interval` / `duration`、状态时长、刷怪 `interval` 均使用模拟秒。主循环使用 `1/60` 模拟秒步长，档案 `speed` 为 1、1.5 或 2 倍的模拟速度。战术扩散与进化的 `duration` 是由战斗代码加到范围技时长上的秒数。 |
| 冰系状态 | 减速与冻结字段存剩余模拟秒。多次冰系命中取已有剩余时间和本次持续时间的较大值，不能由较短效果提前结束；冻结免疫按敌人现有能力判定。 |
| 距离与速度 | 战斗设计坐标为 720 × 1280，范围、半径为设计像素，敌人及投射物速度为设计像素每模拟秒。`triggerDepth` 是战斗高度占比，触发线纵坐标为 `HEIGHT × (1 - triggerDepth)`。 |
| 生命与伤害 | 敌人 `hp` 是模板总生命，`armorShare` 是其中护甲占比。敌人 `damage` 为模板单次防线伤害，技能 `damage` 为运行时构建攻击的基值，范围技可多次结算。实际伤害还受局内等级、配装、暴击、攻击类型及命中分支影响。 |
| 小数比例 | 词条 `value: 0.09` 表示 9% 加成，暴击率 `0.08` 表示 8% 概率。冷却减免 `0.065` 在冷却公式中进入 `1 - bonus`；`critDamage` 进入基础 1 加暴伤的倍率。 |
| 直接倍率 | 关卡 `hp`、波次 `hpScale` / `speedScale` / `attackScale`、战术 `evolution.damage` / `evolution.cooldown`、敌人元素 `resist` 直接参与乘法。例如 `resist.kinetic: 0.55` 表示元素倍率作用部分承受 55% 的物理伤害。缺省倍率为 1。有护甲的模板将对应倍率应用于护甲耗损，剩余溢出和肉身分支按原始伤害处理。 |
| 抽奖权重与计数 | 宝箱 `weight` 是相对权重，抽取概率按本池总权重归一化。其余 `count` 依技能或刷怪分支表示数量，例如怪物数量、额外投射物、穿透或连锁目标数。 |

[战斗计算](../src/battle.js) · [档案属性](../src/profile.js) · [核心里程碑](../src/core-perks.js) · [固定步长](../src/main.js) · [冷却与触发线](../src/config.js)

运行 `node tools/check-data-contract.mjs` 可检查配置 ID、关卡连续性、敌人阶级引用、宝石词条键及商店库存引用。
