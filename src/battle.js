import { DEFENSE, WIDTH, TURRET, WEAPON_SLOTS, clamp, enemyById, flightHeight, seededRandom, skills, skillById, tactics } from './config.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const xpTarget = (level) => 6 + (level - 1) * 4;
const projectileOrigin = { x: TURRET.x, y: TURRET.y - 24 };
const waveBreak = .8;
const canHit = (skill, enemy) => enemy.hp > 0 && !(skill.groundOnly && enemy.spec.airborne);
const aimY = (enemy) => enemy.y - flightHeight(enemy);
const targetPoint = (enemy) => ({ x: enemy.x, y: aimY(enemy) });

function advanceEnemyMotion(enemy, time, dt) {
  enemy.slow = Math.max(0, enemy.slow - dt);
  enemy.freeze = Math.max(0, enemy.freeze - dt);
  if (enemy.freeze > 0) return 'frozen';
  const { spec } = enemy;
  const stop = spec.power === 'ranged' ? DEFENSE - 156 : DEFENSE - 12;
  if (enemy.y >= stop) return 'stopped';
  const sprint = spec.power === 'charge' && Math.sin(time * 2.2 + enemy.phase) > .52;
  enemy.y = Math.min(stop, enemy.y + spec.speed * enemy.speedScale * (sprint ? 1.65 : 1) * (enemy.slow > 0 ? .50 : 1) * dt);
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

function projectileContact(x, y, dx, dy, enemy, justFired) {
  const startX = justFired ? enemy.x : enemy.previousX;
  const startY = justFired ? enemy.y : enemy.previousY;
  const rx = x - startX;
  const ry = y - startY + flightHeight(enemy);
  const vx = dx - (enemy.x - startX);
  const vy = dy - (enemy.y - startY);
  const outside = rx * rx + ry * ry - (enemy.radius + 9) ** 2;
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
    this.clearIn = waveBreak;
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
    this.checkLevel();
  }

  updateWave(dt) {
    const wave = this.currentWave;
    const count = wave.count + Number(Boolean(wave.elite)) + Number(Boolean(wave.boss));
    if (this.spawnIndex >= count) {
      if (this.enemies.length) return;
      this.clearIn -= dt;
      if (this.clearIn > 0) return;
      if (this.wave === this.stage.waves.length - 1) {
        this.state = 'won';
        return;
      }
      this.wave += 1;
      this.spawnIndex = 0;
      this.normalPool = [];
      this.spawnIn = .4;
      this.clearIn = this.wave === this.stage.waves.length - 1 ? 1.8 : waveBreak;
      this.events.push({ kind: 'wave', wave: this.wave + 1 });
      return;
    }
    this.spawnIn -= dt;
    if (this.spawnIn > 0) return;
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
    this.spawnIn += wave.interval;
  }

  spawn(id, x, y = 115) {
    const spec = enemyById[id];
    const size = spec.rank === 'boss' ? 1.9 : spec.rank === 'elite' ? 1.32 : id === 'runner' ? .86 : 1;
    const { hpScale = 1, speedScale = 1, attackScale = 1, bossStrength = 1 } = this.currentWave;
    const strength = spec.rank === 'boss' ? bossStrength : 1;
    const hp = Math.round(spec.hp * this.stage.hp * hpScale * strength);
    this.seen.add(id);
    x ??= 74 + this.random() * (WIDTH - 148);
    this.enemies.push({
      id: this.nextId++, spec, hp, maxHP: hp, size, radius: 20 * size,
      speedScale, damage: Math.round(spec.damage * attackScale * Math.sqrt(strength)),
      x, y, previousX: x, previousY: y,
      drift: (this.random() - .5) * 1.1, phase: this.random() * 6,
      attackIn: .2, slow: 0, freeze: 0, burn: 0, burnDamage: 0, flash: 0,
    });
    if (spec.rank === 'boss') this.events.push({ kind: 'boss', name: spec.name });
  }

  updateEnemies(dt) {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
      const { spec } = enemy;
      if (enemy.burn > 0) {
        this.hurt(enemy, enemy.burnDamage * dt, enemy.burnSkill, false, true);
        enemy.burn -= dt;
        if (enemy.hp <= 0) continue;
      }
      enemy.flash = Math.max(0, enemy.flash - dt);
      const motion = advanceEnemyMotion(enemy, this.time, dt);
      if (motion === 'frozen') continue;
      if (spec.power === 'heal') enemy.hp = Math.min(enemy.maxHP, enemy.hp + enemy.maxHP * .022 * dt);
      if (motion === 'stopped') {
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

  updateWeapons(dt) {
    const targets = this.enemies.filter((enemy) => enemy.hp > 0).sort((a, b) => b.y - a.y);
    for (const [id, weapon] of Object.entries(this.loadout)) {
      weapon.cooldown = Math.max(0, weapon.cooldown - dt);
      if (weapon.cooldown > 0 || !targets.length) continue;
      const skill = skillById[id];
      const inRange = targets.filter((enemy) => canHit(skill, enemy) && distance(enemy, TURRET) <= skill.range);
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
      const reduction = Math.min(tactics.maxCooldownReductionPerSkill, (level - 1) * tactics.cooldownPerLevel);
      weapon.cooldown = weapon.cycle = Math.max(.12, skill.interval * (1 - this.stats.cooldown) * (1 - reduction) * (evolved ? evolution.cooldown : 1));
    }
  }

  fire(shot, target, targets, dt) {
    const { skill, count, radius } = shot;
    if (skill.mode === 'chain') {
      const hit = new Set();
      let from = TURRET;
      let to = target;
      for (let i = 0; to && i < count; i++) {
        const point = targetPoint(to);
        this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, ...point, from, link: i });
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
      const end = skill.id === 'lance' ? targetPoint(target) : { x: TURRET.x + vx * 2, y: TURRET.y + vy * 2 };
      this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, x: end.x, y: end.y, from: TURRET, link: 0,
        targetId: skill.id === 'lance' ? target.id : undefined });
      for (const enemy of (skill.id === 'lance' ? [target] : hits.slice(0, count))) this.impact(enemy, shot);
    } else if (skill.mode === 'zone' || skill.id === 'drop') {
      this.zones.push({ x: target.x, y: Math.min(DEFENSE - 20, aimY(target) + 37), shot, tick: skill.id === 'drop' ? .58 : .06,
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
          index: i, salvo, age: 0,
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
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const dx = p.x - x;
      const dy = p.y - y;
      const hits = [];
      for (const enemy of this.enemies) {
        if (!canHit(p.shot.skill, enemy) || p.hit.has(enemy.id)) continue;
        const t = projectileContact(x, y, dx, dy, enemy, justFired);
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
    this.projectiles = this.projectiles.filter((p) => p.pierce && p.y > 55 && p.x >= -24 && p.x <= WIDTH + 24);
  }

  updateZones(dt) {
    for (const zone of this.zones) {
      zone.life -= dt;
      zone.tick -= dt;
      if (zone.tick <= 0 && zone.life > 0) {
        this.blast(zone, zone.shot);
        zone.tick += zone.shot.skill.id === 'drop' ? 2 : .65;
      }
    }
    this.zones = this.zones.filter((zone) => zone.life > 0);
  }

  blast(at, shot) {
    this.events.push({ kind: 'blast', skill: shot.skill.id, element: shot.skill.element, x: at.x, y: at.y, radius: shot.radius });
    for (const enemy of this.enemies) {
      if (canHit(shot.skill, enemy) && Math.hypot(enemy.x - at.x, aimY(enemy) - at.y) <= shot.radius + enemy.radius * .35) this.impact(enemy, shot);
    }
  }

  impact(enemy, { skill, damage, level }, multiplier = 1, angle) {
    if (!canHit(skill, enemy)) return;
    const crit = this.random() < this.stats.crit;
    const thermalShock = skill.element === 'fire' && enemy.slow > 0;
    const conductive = skill.element === 'shock' && enemy.burn > 0;
    const synergy = thermalShock ? tactics.synergy.thermalShock : conductive ? tactics.synergy.conductive : 1;
    this.hurt(enemy, damage * multiplier * synergy * (crit ? 1 + this.stats.critDamage : 1), skill, crit, false, angle);
    if (enemy.hp <= 0) return;
    const control = (1 + this.stats.control) * (enemy.spec.rank === 'boss' ? .45 : 1);
    if (skill.element === 'fire') {
      enemy.burn = 2.1;
      if (damage * .26 >= enemy.burnDamage) {
        enemy.burnDamage = damage * .26;
        enemy.burnSkill = skill;
      }
    }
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

  hurt(enemy, damage, skill, crit, quiet = false, angle) {
    const { id, element } = skill;
    const dealt = damage * (enemy.spec.resist[element] ?? 1);
    const entry = this.damageBySkill[id] ??= { boss: 0, other: 0 };
    entry[enemy.spec.rank === 'boss' ? 'boss' : 'other'] += Math.min(dealt, enemy.hp);
    enemy.hp -= dealt;
    if (!quiet) {
      enemy.flash = .12;
      this.events.push({ kind: 'hit', skill: id, ...targetPoint(enemy), angle, element, damage: Math.max(1, Math.round(dealt)), crit });
    }
    if (enemy.hp > 0) return;
    this.xp += enemy.spec.xp;
    this.kills += 1;
    this.events.push({ kind: 'death', ...targetPoint(enemy), element, color: enemy.spec.color, size: enemy.size });
    if (enemy.spec.power === 'split') {
      for (const offset of [-24, 24]) this.spawn('drifter', clamp(enemy.x + offset, 35, WIDTH - 35), enemy.y - 35);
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
        choices.push({ type: 'level', spec, name: spec.name, text: `升至 Lv.${weapon.level + 1} · 提高伤害与攻速` });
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
