export const emberCore = {
  directScale: 1.20,
  pressure: { level: 14, damage: .25, radius: .20 },
  stun: { level: 18, chance: .20, duration: 1 },
  burn: { level: 22, duration: 2 },
  freePressure: 26,
  pierceImmunity: 31,
};

export const emberPressure = {
  name: '增压弹',
  description: `爆炸伤害 +${emberCore.pressure.damage * 100}%，爆炸范围 +${emberCore.pressure.radius * 100}%。`,
};

export const coreMilestones = {
  ember: [
    [emberCore.pressure.level, `局内进阶后可选${emberPressure.name}，与其他改装互斥。${emberPressure.description}`],
    [emberCore.stun.level, `直击有 ${emberCore.stun.chance * 100}% 概率使目标眩晕 ${emberCore.stun.duration} 秒`],
    [emberCore.burn.level, `爆炸波及的目标会灼烧 ${emberCore.burn.duration} 秒`],
    [emberCore.freePressure, `学会技能后即可选${emberPressure.name}，可与其他改装叠加`],
    [emberCore.pierceImmunity, '余烬榴弹可以伤害热能免疫目标'],
  ],
  arc: [[2, '击杀留下持续 1 秒的电场'], [6, '命中时有 10% 概率引发额外连锁'], [10, '连锁伤害不再随跳跃衰减']],
  hail: [[2, '霜区中心造成 35% 额外伤害'], [6, '命中时冻结至少 0.6 秒'], [10, '霜区结束时爆发，冻结区域内的敌人 1 秒']],
  lance: [[2, '锁定目标时伤害 +15%'], [6, '击杀后追击附近的一个目标'], [10, '索敌距离增加 200']],
  beam: [[2, '重复命中同一目标时伤害逐次增加 10%，上限 50%'], [6, '击杀会阻止敌人分裂'], [10, '光束宽度 +20%']],
  crawler: [[2, '履带车碰撞范围 +25%'], [6, '每轮派出两辆履带车'], [10, '命中使目标燃烧 1.5 秒']],
  needle: [[2, '命中产生范围电击，造成 35% 额外溅射伤害'], [6, '磁轨长钉额外穿透两个目标'], [10, '溅射伤害提高至本次基础伤害的 100%']],
  rime: [[2, '命中时冻结至少 0.5 秒'], [6, '零度弹额外穿透一个目标'], [10, '爆裂范围 +25%']],
};

export const coreLevelCap = (id) => coreMilestones[id]?.at(-1)[0] ?? 10;
