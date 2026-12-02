import { DEFENSE, ENEMY_ENTRY_Y, WIDTH, TURRET, WEAPON_SLOTS, clamp, enemyById, flightHeight, seededRandom, skills, skillById, skillCooldown, skillTriggerLine, tactics } from './config.js';

const xpTarget = (level) => 9 + (level - 1) * 5;
const projectileOrigin = { x: TURRET.x, y: TURRET.y - 24 };
const canHit = (skill, enemy) => enemy.hp > 0 && !(skill.groundOnly && enemy.spec.airborne);
const aimY = (enemy) => enemy.y - flightHeight(enemy);
const targetPoint = (enemy) => ({ x: enemy.x, y: aimY(enemy) });
function inTriggerRange(skill, enemy) {
  const y = aimY(enemy);
  return canHit(skill, enemy) && y >= skillTriggerLine(skill)
    && Math.hypot(enemy.x - TURRET.x, y - TURRET.y) <= skill.range;
}

function advanceEnemyMotion(enemy, time, dt) {
  enemy.slow = Math.max(0, enemy.slow - dt);
  enemy.freeze = Math.max(0, enemy.freeze - dt);
  enemy.stun = Math.max(0, enemy.stun - dt);
  if (enemy.freeze > 0 || enemy.stun > 0) return 'frozen';
  if (!enemy.speedScale) return 'idle';
  const { spec } = enemy;
  const stop = spec.power === 'ranged' ? DEFENSE - 156 : DEFENSE - 12;
  if (enemy.y >= stop) return 'stopped';
  const sprint = spec.power === 'charge' && Math.sin(time * 2.2 + enemy.phase) > .52;
  enemy.y = Math.min(stop, enemy.y + spec.speed * enemy.speedScale * (sprint ? 1.38 : 1) * (enemy.slow > 0 ? .50 : 1) * dt);
  enemy.x = clamp(enemy.x + Math.sin(enemy.y / 109 + enemy.phase) * enemy.drift * 23 * dt, 28, WIDTH - 28);
  return 'moving';
}

function interceptAngle(target, speed, time, dt) {
  const { x, y } = projectileOrigin;
  const launchY = y + flightHeight(target);
  const stride = speed * dt;
  // The first projectile step occurs after the enemies have already moved.
  let gap = Math.hypot(target.x - x, target.y - launchY) - stride;
  if (gap <= 0 || !(stride > 0)) return Math.atan2(target.y - launchY, target.x - x);
  const forecast = { ...target };
  for (let travel = stride * 2; ; travel += stride) {
    const previousX = forecast.x;
    const previousY = forecast.y;
    time += dt;
    const motion = advanceEnemyMotion(forecast, time, dt);
    const nextGap = Math.hypot(forecast.x - x, forecast.y - launchY) - travel;
    if (nextGap <= 0) {
      const t = gap / (gap - nextGap);
      return Math.atan2(previousY + (forecast.y - previousY) * t - launchY,
        previousX + (forecast.x - previousX) * t - x);
    }
    if (motion === 'stopped') return Math.atan2(forecast.y - launchY, forecast.x - x);
    gap = nextGap;
  }
}

function projectileContact(x, y, dx, dy, enemy, justFired, fraction, size) {
  const startX = justFired ? enemy.x : enemy.previousX;
  const startY = justFired ? enemy.y : enemy.previousY;
  const rx = x - startX;
  const ry = y - startY + flightHeight(enemy);
  const vx = dx - (enemy.x - startX) * fraction;
  const vy = dy - (enemy.y - startY) * fraction;
  const outside = rx * rx + ry * ry - (enemy.radius + 9 * size) ** 2;
  if (outside <= 0) return 0;
  const dot = rx * vx + ry * vy;
  if (dot >= 0) return;
  const speedSquared = vx * vx + vy * vy;
  const discriminant = dot * dot - speedSquared * outside;
  if (discriminant < 0) return;
  const entry = outside / (-dot + Math.sqrt(discriminant));
  if (entry <= 1) return entry;
}

export class Battle {
  constructor(stage, stats, seed) {
    this.stage = stage;
    this.stats = stats;
    this.random = seededRandom(seed);
    this.seed = seed;
    this.state = 'playing';
    this.wave = 0;
    this.spawnIndex = 0;
    this.normalPool = [];
    this.spawnIn = .4;
    this.clearIn = 1.8;
    this.time = 0;
    this.kills = 0;
    this.maxHP = Math.round(580 * (1 + stats.health));
    this.hp = this.maxHP;
    this.level = 1;
    this.xp = 0;
    this.xpTarget = xpTarget(1);
    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.events = [];
    this.seen = new Set();
    this.damageBySkill = {};
    this.loadout = { rifle: { level: 1, cooldown: 0, doctrine: '', evolved: false } };
    this.offer = [];
    this.angle = -Math.PI / 2;
    this.nextId = 1;
  }

  get currentWave() { return this.stage.waves[this.wave]; }
  get waveSpawnCount() {
    const { count, elite, boss } = this.currentWave;
    return count + Number(Boolean(elite)) + Number(Boolean(boss));
  }

  pause() { if (this.state === 'playing') this.state = 'paused'; }
  resume() { if (this.state === 'paused') this.state = 'playing'; }

  step(dt) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.updateWave(dt);
    this.updateEnemies(dt);
    if (this.state !== 'playing') return;
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateZones(dt);
    this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
    this.finishStep(dt);
  }

  finishStep(dt) {
    if (this.wave === this.stage.waves.length - 1 && this.spawnIndex >= this.waveSpawnCount && !this.enemies.length) {
      this.clearIn -= dt;
      if (this.clearIn <= 0) {
        this.state = 'won';
        return;
      }
    }
    this.checkLevel();
  }

  updateWave(dt) {
    this.spawnIn -= dt;
    while (this.spawnIn <= 0 && this.spawnIndex < this.waveSpawnCount) {
      const wave = this.currentWave;
      const count = this.waveSpawnCount;
      let id;
      if (this.spawnIndex < wave.count) {
        if (!this.normalPool.length) this.normalPool = [...wave.normal];
        const index = Math.floor(this.random() * this.normalPool.length);
        [id] = this.normalPool.splice(index, 1);
      } else {
        id = wave.elite && this.spawnIndex === wave.count ? wave.elite : wave.boss;
      }
      this.spawn(id);
      this.spawnIndex += 1;
      if (this.spawnIndex < count || this.wave === this.stage.waves.length - 1) {
        this.spawnIn += wave.interval;
        continue;
      }
      this.wave += 1;
      this.spawnIndex = 0;
      this.normalPool = [];
      this.events.push({ kind: 'wave', wave: this.wave + 1 });
    }
  }

  spawn(id, x, y = ENEMY_ENTRY_Y, waveIndex = this.wave) {
    const spec = enemyById[id];
    const size = spec.rank === 'boss' ? 1.9 : spec.rank === 'elite' ? 1.32 : id === 'runner' ? .86 : 1;
    const { hpScale = 1, speedScale = 1, attackScale = 1, bossStrength = 1 } = this.stage.waves[waveIndex];
    const strength = spec.rank === 'boss' ? bossStrength : 1;
    const totalHP = Math.round(spec.hp * this.stage.hp * hpScale * strength);
    const armor = Math.round(totalHP * (spec.armorShare ?? 0));
    const hp = totalHP - armor;
    this.seen.add(id);
    x ??= 74 + this.random() * (WIDTH - 148);
    const enemy = {
      id: this.nextId++, spec, hp, maxHP: hp, armor, maxArmor: armor, size, radius: 20 * size, waveIndex,
      speedScale, damage: Math.round(spec.damage * attackScale * Math.sqrt(strength)),
      x, y, previousX: x, previousY: y,
      drift: (this.random() - .5) * 1.1, phase: this.random() * 6,
      attackIn: .2, slow: 0, freeze: 0, stun: 0, burn: 0, burnTick: 0, burnDamage: 0, flash: 0,
    };
    this.enemies.push(enemy);
    if (spec.rank === 'boss') this.events.push({ kind: 'boss', name: spec.name, wave: waveIndex + 1 });
    return enemy;
  }

  updateEnemies(dt, attack = true) {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
      const { spec } = enemy;
      if (enemy.burn > 0) {
        enemy.burnTick += Math.min(dt, enemy.burn);
        const left = enemy.burn - dt;
        enemy.burn = left > 1e-8 ? left : 0;
        if (enemy.burnTick >= .5 - 1e-8 || !enemy.burn) {
          this.hurt(enemy, enemy.burnDamage * enemy.burnTick, enemy.burnSkill, false, 'burn');
          enemy.burnTick = 0;
        }
        if (enemy.hp <= 0) continue;
      }
      enemy.flash = Math.max(0, enemy.flash - dt);
      const motion = advanceEnemyMotion(enemy, this.time, dt);
      if (motion === 'frozen') continue;
      if (spec.power === 'heal') enemy.hp = Math.min(enemy.maxHP, enemy.hp + enemy.maxHP * .022 * dt);
      if (motion === 'stopped' && attack) {
        enemy.attackIn -= dt;
        if (enemy.attackIn > 0) continue;
        enemy.attackIn += spec.rank === 'boss' ? .88 : 1.12;
        this.hp = Math.max(0, this.hp - enemy.damage);
        this.events.push({ kind: 'wall', x: enemy.x, y: DEFENSE, from: targetPoint(enemy) });
        if (!this.hp) {
          this.state = 'lost';
          return;
        }
      }
    }
  }

  weaponSpec(id) { return skillById[id]; }

  hasTarget(skill) { return this.enemies.some((enemy) => inTriggerRange(skill, enemy)); }

  updateWeapons(dt, firing = true) {
    const targets = this.enemies.filter((enemy) => enemy.hp > 0).sort((a, b) => b.y - a.y);
    for (const [id, weapon] of Object.entries(this.loadout)) {
      weapon.cooldown = Math.max(0, weapon.cooldown - dt);
      if (!firing || weapon.cooldown > 0 || !targets.length) continue;
      const skill = this.weaponSpec(id);
      const inRange = targets.filter((enemy) => inTriggerRange(skill, enemy));
      if (!inRange.length) continue;
      const { level, doctrine, evolved } = weapon;
      const { evolution, focused, wide } = tactics;
      const damage = skill.damage * (1 + tactics.damagePerLevel * (level - 1)) * (evolved ? evolution.damage : 1)
        * (1 + this.stats.power + (this.stats[skill.element] ?? 0) + (this.stats.skillBonus[id] ?? 0))
        * (doctrine === 'focused' ? focused.damage : 1);
      const radius = skill.radius * (1 + tactics.radiusPerLevel * (level - 1) + this.stats.area + (doctrine === 'wide' ? wide.radius : 0));
      const count = skill.count + (doctrine === 'wide' ? wide.count : 0) + (evolved ? evolution.count : 0);
      const duration = skill.duration + (doctrine === 'wide' ? wide.duration : 0) + (evolved ? evolution.duration : 0);
      const shot = { skill, damage, radius, count, duration, level, evolved };
      const target = skill.id === 'lance' ? inRange.find((enemy) => enemy.spec.rank !== 'normal') ?? inRange[0] : inRange[0];
      this.fire(shot, target, inRange, dt);
      weapon.cooldown = weapon.cycle = skillCooldown(skill, weapon, this.stats.cooldown);
    }
  }

  fire(shot, target, targets, dt) {
    const { skill, count, radius } = shot;
    const size = skill.size ?? 1;
    if (skill.mode === 'chain') {
      const hit = new Set();
      let from = TURRET;
      let to = target;
      for (let i = 0; to && i < count; i++) {
        const point = targetPoint(to);
        this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, ...point, from, link: i, size });
        this.impact(to, shot, 1 - i * .10);
        hit.add(to.id);
        from = point;
        to = targets.find((enemy) => canHit(skill, enemy) && !hit.has(enemy.id)
          && Math.hypot(enemy.x - from.x, aimY(enemy) - from.y) <= radius);
      }
    } else if (skill.mode === 'beam') {
      const vx = target.x - TURRET.x;
      const vy = aimY(target) - TURRET.y;
      const length = Math.hypot(vx, vy) || 1;
      const hits = targets.filter((enemy) => Math.abs((enemy.x - TURRET.x) * vy - (aimY(enemy) - TURRET.y) * vx) / length <= radius);
      const span = Math.min(skill.range / length, (TURRET.y - skillTriggerLine(skill)) / -vy);
      const end = skill.id === 'lance' ? targetPoint(target) : { x: TURRET.x + vx * span, y: TURRET.y + vy * span };
      this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, x: end.x, y: end.y, from: TURRET, link: 0, size,
        targetId: skill.id === 'lance' ? target.id : undefined });
      for (const enemy of (skill.id === 'lance' ? [target] : hits.slice(0, count))) this.impact(enemy, shot);
    } else if (skill.mode === 'zone' || skill.id === 'drop') {
      this.zones.push({ x: target.x, y: Math.min(DEFENSE - 20, aimY(target) + 37), shot, tick: .06,
        life: skill.id === 'drop' ? skill.duration : shot.duration });
    } else {
      const salvo = skill.mode === 'salvo' ? count : skill.id === 'rifle' ? 1 + count : 1;
      const firingAngle = interceptAngle(target, skill.speed, this.time, dt);
      const angles = new Map([[target, firingAngle]]);
      for (let i = 0; i < salvo; i++) {
        const aim = targets[i % targets.length];
        if (!angles.has(aim)) angles.set(aim, interceptAngle(aim, skill.speed, this.time, dt));
        const angle = angles.get(aim);
        this.projectiles.push({
          ...projectileOrigin, vx: Math.cos(angle) * skill.speed, vy: Math.sin(angle) * skill.speed,
          shot, hit: new Set(), pierce: skill.mode === 'pierce' ? count : 1 + Number(skill.id === 'rifle' && shot.evolved),
          index: i, salvo, age: 0, distanceLeft: skill.range,
        });
      }
      if (skill.id === 'rifle') this.angle = firingAngle;
      const kind = skill.id === 'drone' ? 'deploy' : 'fire';
      this.events.push({ kind, skill: skill.id, element: skill.element, angle: firingAngle, count: salvo });
    }
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      const x = p.x;
      const y = p.y;
      const justFired = p.age === 0;
      const travel = Math.hypot(p.vx, p.vy) * dt;
      const distanceLeft = p.distanceLeft ?? p.shot.skill.range;
      const fraction = travel > distanceLeft ? distanceLeft / travel : 1;
      const flight = dt * fraction;
      p.distanceLeft = distanceLeft - travel * fraction;
      p.age += flight;
      p.x += p.vx * flight;
      p.y += p.vy * flight;
      const dx = p.x - x;
      const dy = p.y - y;
      const hits = [];
      for (const enemy of this.enemies) {
        if (!canHit(p.shot.skill, enemy) || p.hit.has(enemy.id)) continue;
        const t = projectileContact(x, y, dx, dy, enemy, justFired, fraction, p.shot.skill.size ?? 1);
        if (t !== undefined) hits.push({ enemy, t });
      }
      hits.sort((a, b) => a.t - b.t);
      for (const { enemy } of hits) {
        p.hit.add(enemy.id);
        if (p.shot.skill.mode === 'blast') this.blast(targetPoint(enemy), p.shot);
        else this.impact(enemy, p.shot, 1, Math.atan2(p.vy, p.vx));
        p.pierce -= 1;
        if (!p.pierce) break;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.pierce && p.distanceLeft > 1e-8 && p.y > 55 && p.x >= -24 && p.x <= WIDTH + 24);
  }

  updateZones(dt) {
    for (const zone of this.zones) {
      zone.life -= dt;
      if (zone.shot.skill.id === 'drop') {
        if (zone.life <= 0) this.blast(zone, zone.shot);
        continue;
      }
      zone.tick -= dt;
      if (zone.tick <= 0 && zone.life > 0) {
        this.blast(zone, zone.shot);
        zone.tick += .65;
      }
    }
    this.zones = this.zones.filter((zone) => zone.life > 0);
  }

  blast(at, shot) {
    this.events.push({ kind: 'blast', skill: shot.skill.id, element: shot.skill.element, x: at.x, y: at.y, radius: shot.radius });
    const targets = this.enemies.length;
    for (let index = 0; index < targets; index++) {
      const enemy = this.enemies[index];
      if (canHit(shot.skill, enemy) && Math.hypot(enemy.x - at.x, aimY(enemy) - at.y) <= shot.radius + enemy.radius * .35) this.impact(enemy, shot);
    }
  }

  impact(enemy, { skill, damage, level }, multiplier = 1, angle) {
    if (!canHit(skill, enemy)) return;
    const crit = this.random() < this.stats.crit;
    const thermalShock = skill.element === 'fire' && enemy.slow > 0;
    const conductive = skill.element === 'shock' && enemy.burn > 0;
    const synergy = thermalShock ? tactics.synergy.thermalShock : conductive ? tactics.synergy.conductive : 1;
    this.hurt(enemy, damage * multiplier * synergy * (crit ? 1 + this.stats.critDamage : 1), skill, crit, 'hit', angle);
    if (enemy.hp <= 0) return;
    const control = (1 + this.stats.control) * (enemy.spec.rank === 'boss' ? .45 : 1);
    if (skill.burnTime) {
      if (!enemy.burn || damage * .26 >= enemy.burnDamage) {
        enemy.burnDamage = damage * .26;
        enemy.burnSkill = skill;
        enemy.burn = Math.max(enemy.burn, skill.burnTime);
      }
    }
    if (skill.stunTime) enemy.stun = Math.max(enemy.stun, skill.stunTime * control);
    if (skill.element === 'ice') {
      enemy.slow = 1.35 * control;
      if (enemy.spec.power !== 'freeze') enemy.freeze = (.25 + .07 * level) * control;
    }
    if (skill.element === 'wind' || skill.id === 'crawler') {
      enemy.y = Math.max(115, enemy.y - 33 * control);
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
    }
  }

  hurt(enemy, damage, skill, crit, kind = 'hit', angle) {
    const { id, element } = skill;
    const resistance = enemy.spec.resist[element] ?? 1;
    if (!resistance && (enemy.armor > 0 || !enemy.maxArmor)) return;
    let absorbed = 0;
    if (enemy.armor > 0) {
      absorbed = Math.min(enemy.armor, damage * resistance);
      enemy.armor -= absorbed;
      if (enemy.armor === 0) this.events.push({ kind: 'armor', ...targetPoint(enemy), size: enemy.size });
    }
    const remaining = absorbed > 0 ? Math.max(0, damage - absorbed / resistance) : damage;
    const bodyDamage = remaining * (enemy.maxArmor ? 1 : resistance);
    const dealt = absorbed + Math.min(bodyDamage, enemy.hp);
    const entry = this.damageBySkill[id] ??= { boss: 0, other: 0 };
    entry[enemy.spec.rank === 'boss' ? 'boss' : 'other'] += dealt;
    enemy.hp -= bodyDamage;
    if (kind === 'hit') enemy.flash = .12;
    if (dealt > 0) this.events.push({ kind, skill: id, ...targetPoint(enemy), angle, element, damage: Math.max(1, Math.round(dealt)), crit });
    if (enemy.hp > 0) return;
    this.xp += enemy.spec.xp;
    this.kills += 1;
    this.events.push({ kind: 'death', ...targetPoint(enemy), element, color: enemy.spec.color, size: enemy.size });
    if (enemy.spec.splitInto) {
      this.events.push({ kind: 'split', ...targetPoint(enemy), size: enemy.size });
      for (const [index, id] of enemy.spec.splitInto.entries()) {
        const offset = (index - .5) * 52;
        this.spawn(id, clamp(enemy.x + offset, 35, WIDTH - 35), enemy.y - 30, enemy.waveIndex);
      }
    }
  }

  checkLevel() {
    if (this.state !== 'playing' || this.xp < this.xpTarget) return;
    this.xp -= this.xpTarget;
    this.level++;
    this.xpTarget = xpTarget(this.level);
    const choices = [];
    for (const spec of skills) {
      const weapon = this.loadout[spec.id];
      const prerequisite = spec.requires && !this.loadout[spec.requires];
      if (!weapon && !prerequisite && spec.unlock <= this.level && Object.keys(this.loadout).length < WEAPON_SLOTS) {
        choices.push({ type: 'learn', spec, name: spec.name, text: spec.description });
      } else if (weapon && weapon.level < spec.maxLevel) {
        const next = { ...weapon, level: weapon.level + 1 };
        const faster = skillCooldown(spec, next, this.stats.cooldown) < skillCooldown(spec, weapon, this.stats.cooldown);
        choices.push({ type: 'level', spec, name: spec.name, text: `升至 Lv.${next.level} · 提高伤害${faster ? '与攻速' : ''}` });
      } else if (weapon && !weapon.evolved) {
        choices.push({ type: 'evolve', spec, name: spec.name, text: spec.upgrade });
      }
      if (weapon?.level >= 2 && !weapon.doctrine) {
        const { focused, wide } = tactics;
        choices.push({ type: 'focused', spec, name: spec.name + ' · ' + focused.label, text: focused.description });
        if (spec.id !== 'lance') {
          const text = spec.id === 'rifle' || spec.mode === 'salvo' ? wide.salvoDescription : wide.description;
          choices.push({ type: 'wide', spec, name: spec.name + ' · ' + wide.label, text });
        }
      }
    }
    const reserves = [...tactics.reserves];
    this.offer = [];
    while (choices.length && this.offer.length < 3) {
      const index = Math.floor(this.random() * choices.length);
      this.offer.push(choices.splice(index, 1)[0]);
    }
    while (this.offer.length < 3) this.offer.push(reserves.shift());
    this.state = 'selecting';
  }

  choose(index) {
    const choice = this.offer[index];
    if (this.state !== 'selecting' || !choice) return;
    const { type, spec } = choice;
    if (type === 'learn') this.loadout[spec.id] = { level: 1, cooldown: .16, doctrine: '', evolved: false };
    if (type === 'level') this.loadout[spec.id].level++;
    if (type === 'evolve') {
      this.loadout[spec.id].level++;
      this.loadout[spec.id].evolved = true;
    }
    if (type === 'focused' || type === 'wide') this.loadout[spec.id].doctrine = type;
    if (type === 'repair') this.hp = Math.min(this.maxHP, this.hp + Math.round(this.maxHP * choice.value));
    if (type === 'power') this.stats.power += choice.value;
    if (type === 'cooldown') this.stats.cooldown = Math.min(.56, this.stats.cooldown + choice.value);
    this.offer = [];
    this.state = 'playing';
    this.checkLevel();
  }
}
