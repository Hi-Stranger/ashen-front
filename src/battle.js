import { DEFENSE, ENEMY_ENTRY_Y, HEIGHT, WIDTH, SCOUT, WEAPON_SLOTS, clamp, enemyById, flightHeight, seededRandom, skills, skillById, skillCooldown, skillTriggerLine, tactics } from './config.js';
import { emberCore, emberPressure } from './core-perks.js';
import { fireRiflePerk, rifleBonuses, riflePerkEffects } from './rifle-tree.js';

const xpTarget = (level) => 9 + (level - 1) * 5;
const projectileOrigin = { x: SCOUT.x, y: SCOUT.y - 24 };
const elementalRifles = {
  shock: { ...skillById.rifle, element: 'shock', stunTime: riflePerkEffects.stunTime },
  ice: { ...skillById.rifle, element: 'ice' },
  fire: { ...skillById.rifle, element: 'fire', burnTime: riflePerkEffects.burnTime },
};
const canHit = (skill, enemy) => enemy.hp > 0 && !(skill.groundOnly && enemy.spec.airborne);
const aimY = (enemy) => enemy.y - flightHeight(enemy);
const targetPoint = (enemy) => ({ x: enemy.x, y: aimY(enemy) });
function inTriggerRange(skill, enemy) {
  const y = aimY(enemy);
  return canHit(skill, enemy) && y >= skillTriggerLine(skill)
    && Math.hypot(enemy.x - SCOUT.x, y - SCOUT.y) <= skill.range;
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
    this.rifle = stats.rifle ?? rifleBonuses(0);
    this.riflePassives = new Set(this.rifle.passives);
    this.riflePerks = new Set();
    this.rifleElement = '';
    this.rifleAmmo = 0;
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
    this.gemTraits = stats.gemTraits ?? {};
    this.maxHP = Math.round(580 * (1 + stats.health) + 100 * this.trait('wall-armor'));
    this.hp = this.maxHP;
    this.wallBlocks = 5 * this.trait('wall-block');
    this.wallDamage = 0;
    this.wallGuardUntil = 0;
    this.wallGuardUsed = false;
    this.crawlerKills = 0;
    this.dropLaunches = 0;
    this.vortexHits = 0;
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

  snapshot() {
    const { stage, rifle, riflePassives, riflePerks, random, gemTraits, events, seen, enemies, projectiles, ...state } = this;
    return {
      ...state, randomState: random.state(), seen: [...seen], riflePerks: [...riflePerks],
      enemies: enemies.map(({ spec, ...enemy }) => ({ ...enemy, type: spec.id })),
      projectiles: projectiles.map(({ hit, ...projectile }) => ({ ...projectile, hit: [...hit] })),
    };
  }

  static fromSnapshot(stage, snapshot) {
    if (!snapshot || !Number.isInteger(snapshot.seed) || !Number.isInteger(snapshot.randomState)
      || !['playing', 'paused', 'selecting', 'won', 'lost'].includes(snapshot.state)
      || !Number.isInteger(snapshot.wave) || !stage.waves[snapshot.wave]
      || !snapshot.stats?.skillBonus || !snapshot.loadout?.rifle) return;
    const rifle = snapshot.stats.rifle;
    if (rifle && (!Array.isArray(rifle.passives) || !Array.isArray(rifle.perks))) return;
    snapshot = structuredClone(snapshot);
    const run = new Battle(stage, snapshot.stats, snapshot.seed);
    const defaults = run.snapshot();
    const keys = Object.keys(defaults);
    for (const key of keys) {
      const example = defaults[key];
      const value = snapshot[key];
      if (Array.isArray(example) ? !Array.isArray(value)
        : typeof example === 'number' ? !Number.isFinite(value)
        : typeof value !== typeof example || value === null) return;
    }
    if (snapshot.enemies.some((enemy) => !enemy || !Object.hasOwn(enemyById, enemy.type))
      || snapshot.projectiles.some((p) => !p?.shot?.skill || !Array.isArray(p.hit))
      || snapshot.zones.some((zone) => !zone?.shot?.skill)
      || (snapshot.state === 'selecting' && (snapshot.offer.length !== 3 || snapshot.offer.some((choice) => !choice?.type)))) return;
    const { randomState, seen, riflePerks, enemies, projectiles, ...state } = Object.fromEntries(keys.map((key) => [key, snapshot[key]]));
    Object.assign(run, state, {
      random: seededRandom(randomState), seen: new Set(seen), riflePerks: new Set(riflePerks),
      enemies: enemies.map(({ type, ...enemy }) => ({ ...enemy, spec: enemyById[type] })),
      projectiles: projectiles.map(({ hit, ...projectile }) => ({ ...projectile, hit: new Set(hit) })),
    });
    return run;
  }

  get currentWave() { return this.stage.waves[this.wave]; }
  trait(id) { return this.gemTraits[id] ?? 0; }
  calibrated(id, level) { return (this.stats.coreLevels?.[id] ?? 0) >= level; }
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
      this.dropLaunches = 0;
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
        this.defenseHit(enemy, dt);
        if (!this.hp) {
          this.state = 'lost';
          return;
        }
      }
    }
  }

  defenseHit(enemy, dt) {
    this.events.push({ kind: 'wall', x: enemy.x, y: DEFENSE, from: targetPoint(enemy) });
    if (this.wallGuardUntil > this.time) return;
    if (this.wallBlocks > 0) {
      this.wallBlocks -= 1;
      this.hurt(enemy, this.buildShot(skillById.rifle).damage * .5, skillById.rifle, false);
      return;
    }
    const previous = this.hp;
    this.hp = Math.max(0, this.hp - Math.max(0, enemy.damage - 10 * this.trait('wall-armor')));
    if (!this.hp) return;
    if (this.trait('wall-guard') && !this.wallGuardUsed && this.hp < this.maxHP * .25) {
      this.wallGuardUsed = true;
      this.wallGuardUntil = this.time + 4;
    }
    if (!this.trait('wall-support')) return;
    this.wallDamage += previous - this.hp;
    const threshold = this.maxHP * .08;
    while (this.wallDamage >= threshold) {
      this.wallDamage -= threshold;
      const skill = this.weaponSpec('crawler');
      const target = canHit(skill, enemy) ? enemy : this.enemies.find((entry) => canHit(skill, entry)) ?? enemy;
      this.fire(this.buildShot(skill), target, [target], dt);
    }
  }

  weaponSpec(id) {
    const skill = skillById[id];
    if (id === 'rifle' && this.rifleElement) return elementalRifles[this.rifleElement];
    if (id === 'lance' && this.calibrated(id, 10)) return { ...skill, range: skill.range + 200, triggerDepth: skill.triggerDepth + 200 / HEIGHT };
    if (id === 'crawler' && this.calibrated(id, 2)) return { ...skill, size: (skill.size ?? 1) * 1.25, burnTime: this.calibrated(id, 10) ? 1.5 : skill.burnTime };
    return skill;
  }

  hasTarget(skill) { return this.enemies.some((enemy) => inTriggerRange(skill, enemy)); }

  cooldownFor(skill, weapon) {
    const rifleFireRate = this.riflePerks.has('rapid') ? 1 + riflePerkEffects.rapidFire : 1;
    return skillCooldown(skill, weapon, this.stats.cooldown)
      / (skill.id === 'rifle' ? (1 + this.rifle.reload) * rifleFireRate : 1)
      * (skill.id === 'beam' ? Math.max(.5, 1 - .05 * this.trait('beam-cycle')) : 1)
      * (skill.id === 'crawler' ? 1 - this.crawlerReduction() : 1);
  }

  crawlerReduction() {
    return Math.min(.15, this.crawlerKills * .02) * Number(this.trait('crawler-cycle') > 0);
  }

  buildShot(skill, weapon = this.loadout[skill.id] ?? { level: 1 }) {
    const { id } = skill;
    const { level, doctrine, evolved, overcharged } = weapon;
    const { evolution, focused, wide } = tactics;
    const traitDamage = .05 * this.trait('attack')
      + (skill.mode === 'beam' ? .20 * this.trait('energy') : 0)
      + (skill.element === 'kinetic' ? .15 * this.trait('kinetic') : 0)
      + (skill.mode === 'blast' ? .15 * this.trait('blast') : 0)
      + (this.level <= 5 ? .60 * this.trait('opening') : 0) + (id === 'lance' && this.calibrated(id, 2) ? .15 : 0);
    const base = skill.damage * (1 + tactics.damagePerLevel * (level - 1)) * (evolved ? evolution.damage : 1)
      * (doctrine === 'focused' ? focused.damage : 1);
    const damageFactor = 1 + this.stats.power + (this.stats[skill.element] ?? 0) + (this.stats.skillBonus[id] ?? 0) + traitDamage;
    const blastBonus = id === 'ember' ? .20 * this.trait('ember-blast') : 0;
    const pressure = id === 'ember' && overcharged;
    const rifleAmp = this.riflePerks.has('amplify') ? riflePerkEffects.amplifiedDamage : 1;
    const rifleScale = id === 'rifle' ? (1 + this.rifle.power) * rifleAmp : 1;
    const damage = base * (damageFactor + blastBonus) * (pressure ? 1 + emberCore.pressure.damage : 1) * rifleScale;
    const directDamage = id === 'ember' ? base * damageFactor * emberCore.directScale * (1 + .20 * this.trait('ember-impact')) : undefined;
    const radius = skill.radius * (1 + tactics.radiusPerLevel * (level - 1) + this.stats.area + (doctrine === 'wide' ? wide.radius : 0)
      + (id === 'ember' ? .15 * this.trait('ember-blast') : 0) + (id === 'beam' && this.calibrated(id, 10) ? .20 : 0)
      + (id === 'rime' && this.calibrated(id, 10) ? .25 : 0)) * (pressure ? 1 + emberCore.pressure.radius : 1);
    const count = skill.count + (doctrine === 'wide' ? wide.count : 0) + (evolved ? evolution.count : 0)
      + (id === 'shear' ? 3 * this.trait('shear-pierce') : 0) + (id === 'needle' && this.calibrated(id, 6) ? 2 : 0);
    const duration = (skill.duration + (doctrine === 'wide' ? wide.duration : 0) + (evolved ? evolution.duration : 0))
      * (id === 'pitch' ? 1 + .16 * this.trait('pitch-time') : 1);
    return { skill, damage, directDamage, radius, count, duration, level, evolved, doctrine };
  }

  projectilePierce({ skill, count, evolved }) {
    if (skill.mode === 'pierce') return count;
    if (skill.id === 'rifle') return 1 + Number(Boolean(evolved)) + this.trait('rifle-pierce');
    if (skill.id === 'rime') return 1 + this.trait('rime-pierce') + Number(this.calibrated('rime', 6));
    return 1;
  }

  updateWeapons(dt, firing = true) {
    const targets = this.enemies.filter((enemy) => enemy.hp > 0).sort((a, b) => b.y - a.y);
    for (const [id, weapon] of Object.entries(this.loadout)) {
      weapon.cooldown = Math.max(0, weapon.cooldown - dt);
      if (!firing || weapon.cooldown > 0 || !targets.length) continue;
      const skill = this.weaponSpec(id);
      const inRange = targets.filter((enemy) => inTriggerRange(skill, enemy));
      if (!inRange.length) continue;
      const shot = this.buildShot(skill, weapon);
      const target = skill.id === 'lance' ? inRange.find((enemy) => enemy.spec.rank !== 'normal') ?? inRange[0] : inRange[0];
      weapon.cooldown = weapon.cycle = this.cooldownFor(skill, weapon);
      this.fire(shot, target, inRange, dt);
    }
  }

  fire(shot, target, targets, dt) {
    const { skill, count, radius } = shot;
    const size = skill.size ?? 1;
    if (skill.mode === 'chain') {
      const hit = new Set();
      let from = shot.origin ?? SCOUT;
      let to = target;
      for (let i = 0; to && i < count; i++) {
        const point = targetPoint(to);
        this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, ...point, from, link: i, size });
        this.impact(to, shot, this.calibrated('arc', 10) && !shot.secondary ? 1 : 1 - i * .10);
        hit.add(to.id);
        from = point;
        to = targets.find((enemy) => canHit(skill, enemy) && !hit.has(enemy.id)
          && Math.hypot(enemy.x - from.x, aimY(enemy) - from.y) <= radius);
      }
    } else if (skill.mode === 'beam') {
      const vx = target.x - SCOUT.x;
      const vy = aimY(target) - SCOUT.y;
      const length = Math.hypot(vx, vy) || 1;
      const hits = targets.filter((enemy) => Math.abs((enemy.x - SCOUT.x) * vy - (aimY(enemy) - SCOUT.y) * vx) / length <= radius);
      const span = Math.min(skill.range / length, (SCOUT.y - skillTriggerLine(skill)) / -vy);
      const end = skill.id === 'lance' ? targetPoint(target) : { x: SCOUT.x + vx * span, y: SCOUT.y + vy * span };
      this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, x: end.x, y: end.y, from: SCOUT, link: 0, size,
        targetId: skill.id === 'lance' ? target.id : undefined });
      for (const enemy of (skill.id === 'lance' ? [target] : hits.slice(0, count))) this.impact(enemy, shot);
    } else if (skill.mode === 'zone' || skill.id === 'drop') {
      if (skill.id === 'drop' && this.trait('drop-focus')) {
        shot.critBonus = ++this.dropLaunches * .06 * this.trait('drop-focus');
      }
      this.zones.push({ x: target.x, y: Math.min(DEFENSE - 20, aimY(target) + 37), shot, tick: .06,
        life: skill.id === 'drop' ? skill.duration : shot.duration });
    } else {
      let salvo = skill.mode === 'salvo' ? count : skill.id === 'rifle' ? 1 + count : 1 + Number(skill.id === 'crawler' && this.calibrated('crawler', 6));
      if (skill.id === 'rifle') {
        this.rifleAmmo += salvo * this.rifle.magazine;
        const extra = Math.floor(this.rifleAmmo + 1e-9);
        this.rifleAmmo -= extra;
        salvo += extra;
      }
      const firingAngle = interceptAngle(target, skill.speed, this.time, dt);
      const angles = new Map([[target, firingAngle]]);
      const pierce = this.projectilePierce(shot);
      const rifle = skill.id === 'rifle';
      const bounces = rifle && this.riflePerks.has('bounce') ? riflePerkEffects.bounces
        : skill.id === 'ember' ? this.trait('ember-bounce') : 0;
      const roundScales = [1];
      if (rifle && shot.doctrine === 'wide') roundScales.push(this.riflePassives.has('salvo-plus') ? 1 : riflePerkEffects.extraRoundDamage);
      if (rifle && shot.evolved) roundScales.push(this.riflePassives.has('burst-plus') ? 1 : riflePerkEffects.extraRoundDamage);
      for (let i = 0; i < salvo; i++) {
        const aim = targets[i % targets.length];
        if (!angles.has(aim)) angles.set(aim, interceptAngle(aim, skill.speed, this.time, dt));
        const angle = angles.get(aim);
        const scale = roundScales[i] ?? 1;
        this.projectiles.push({
          ...projectileOrigin, vx: Math.cos(angle) * skill.speed, vy: Math.sin(angle) * skill.speed,
          shot: scale === 1 ? shot : { ...shot, damage: shot.damage * scale }, hit: new Set(), pierce, bounces,
          index: i, salvo, age: 0, distanceLeft: skill.range,
        });
      }
      if (skill.id === 'rifle') this.angle = firingAngle;
      const kind = skill.id === 'drone' ? 'deploy' : 'fire';
      this.events.push({ kind, skill: skill.id, element: skill.element, angle: firingAngle, count: salvo });
    }
  }

  updateProjectiles(dt) {
    const fragments = [];
    for (const p of this.projectiles) {
      const x = p.x;
      const y = p.y;
      const justFired = p.age === 0;
      const travel = Math.hypot(p.vx, p.vy) * dt;
      const distanceLeft = p.distanceLeft ?? p.shot.skill.range;
      const wall = p.vx < 0 ? 0 : WIDTH;
      const toWall = p.bounces && p.vx ? (wall - x) / (p.vx * dt) : Infinity;
      const fraction = Math.min(1, travel > distanceLeft ? distanceLeft / travel : 1, toWall);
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
      for (const { enemy, t } of hits) {
        if (!canHit(p.shot.skill, enemy)) continue;
        p.hit.add(enemy.id);
        if (p.shot.skill.mode === 'blast') this.blast(targetPoint(enemy), p.shot, enemy.id);
        else {
          const angle = Math.atan2(p.vy, p.vx);
          this.impact(enemy, p.shot, 1, angle);
          if (p.shot.skill.id === 'rifle' && !p.shot.secondary && this.riflePerks.has('split')) {
            const shot = { ...p.shot, damage: p.shot.damage * riflePerkEffects.fragmentDamage, secondary: true };
            for (const spread of [-.38, .38]) {
              const speed = shot.skill.speed * .8;
              fragments.push({ x: x + dx * t, y: y + dy * t, vx: Math.cos(angle + spread) * speed,
                vy: Math.sin(angle + spread) * speed, shot, hit: new Set([enemy.id]), pierce: 1, age: 0, distanceLeft: 215,
                bounces: this.riflePerks.has('bounce') ? riflePerkEffects.bounces : 0 });
            }
          }
        }
        p.pierce -= 1;
        if (!p.pierce) break;
      }
      if (fraction === toWall) {
        p.x = wall;
        p.vx = -p.vx;
        p.bounces -= 1;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.pierce && p.distanceLeft > 1e-8 && p.y > 55 && p.x >= -24 && p.x <= WIDTH + 24);
    for (const fragment of fragments) this.projectiles.push(fragment);
  }

  updateZones(dt) {
    for (const zone of this.zones) {
      zone.life -= dt;
      if (zone.shot.skill.id === 'drop') {
        if (zone.life <= 0) this.blast(zone, zone.shot);
        continue;
      }
      if (zone.life <= 0 && zone.shot.skill.id === 'hail' && this.calibrated('hail', 10)) {
        this.blast(zone, { ...zone.shot, freeze: 1, secondary: true });
      }
      zone.tick -= dt;
      if (zone.tick <= 0 && zone.life > 0) {
        this.blast(zone, zone.shot);
        zone.tick += .65;
      }
    }
    this.zones = this.zones.filter((zone) => zone.life > 0);
  }

  blast(at, shot, directId) {
    this.events.push({ kind: 'blast', skill: shot.skill.id, element: shot.skill.element, x: at.x, y: at.y, radius: shot.radius });
    const ember = shot.skill.id === 'ember';
    const splash = ember ? { ...shot, burnTime: this.calibrated('ember', emberCore.burn.level) ? emberCore.burn.duration : 0 } : shot;
    const direct = ember && directId !== undefined ? { ...shot, damage: shot.directDamage ?? shot.damage, directHit: true } : undefined;
    const targets = this.enemies.length;
    for (let index = 0; index < targets; index++) {
      const enemy = this.enemies[index];
      if (enemy.id === shot.excludeId || !canHit(shot.skill, enemy)) continue;
      const distance = Math.hypot(enemy.x - at.x, aimY(enemy) - at.y);
      if (distance <= shot.radius + enemy.radius * .35) {
        const center = shot.skill.id === 'hail' && this.calibrated('hail', 2) && distance <= shot.radius * .45 ? .35 : 0;
        this.impact(enemy, enemy.id === directId && direct ? direct : splash, 1 + center);
      }
    }
  }

  impact(enemy, shot, multiplier = 1, angle) {
    const { skill, damage, level, secondary, critBonus = 0 } = shot;
    if (!canHit(skill, enemy)) return;
    const rifle = skill.id === 'rifle' ? this.rifle : null;
    const crit = this.random() < Math.min(.8, this.stats.crit + (rifle?.crit ?? 0)) + critBonus;
    const thermalShock = skill.element === 'fire' && enemy.slow > 0;
    const conductive = skill.element === 'shock' && enemy.burn > 0;
    const synergy = thermalShock ? tactics.synergy.thermalShock : conductive ? tactics.synergy.conductive : 1;
    const healthy = enemy.hp > enemy.maxHP * .70 ? .50 * this.trait('healthy') : 0;
    const affected = enemy.slow || enemy.freeze || enemy.burn || enemy.stun;
    const vortex = affected && skill.id === 'vortex' && !secondary ? .60 * this.trait('vortex-control') : 0;
    const beam = skill.id === 'beam' && this.calibrated('beam', 2) ? (enemy.beamHits = Math.min(6, (enemy.beamHits ?? 0) + 1)) - 1 : 0;
    const critMultiplier = crit ? 1 + this.stats.critDamage + (rifle?.critDamage ?? 0) : 1;
    const dealt = this.hurt(enemy, damage * multiplier * synergy * (1 + healthy + vortex + beam * .1) * critMultiplier,
      skill, crit, 'hit', angle, secondary);
    if (!dealt) return;
    if (!secondary) this.skillHit(enemy, shot);
    if (enemy.hp <= 0) return;
    const control = (1 + this.stats.control) * (enemy.spec.rank === 'boss' ? .45 : 1);
    const status = 1 + .30 * this.trait('status');
    const burnTime = shot.burnTime ?? skill.burnTime;
    if (burnTime) {
      if (!enemy.burn || damage * .26 >= enemy.burnDamage) {
        enemy.burnDamage = damage * .26;
        enemy.burnSkill = skill;
        enemy.burn = Math.max(enemy.burn, burnTime * status);
      }
    }
    if (skill.stunTime) enemy.stun = Math.max(enemy.stun, skill.stunTime * control * status);
    if (shot.directHit && skill.id === 'ember') {
      this.knockback(enemy, 22 * (1 + .50 * this.trait('ember-impact')) * control);
      if (this.calibrated(skill.id, emberCore.stun.level) && this.random() < emberCore.stun.chance) {
        enemy.stun = Math.max(enemy.stun, emberCore.stun.duration * control * status);
      }
    }
    if (skill.element === 'ice') {
      enemy.slow = Math.max(enemy.slow, 1.35 * control * status);
      const iceFloor = skill.id === 'rime' && this.calibrated('rime', 2) ? .5 : skill.id === 'hail' && this.calibrated('hail', 6) ? .6 : 0;
      if (enemy.spec.power !== 'freeze') enemy.freeze = Math.max(enemy.freeze, Math.max(.25 + .07 * level, iceFloor, shot.freeze ?? 0) * control * status);
    }
    if (skill.element === 'wind' || skill.id === 'crawler') {
      this.knockback(enemy, 33 * control);
    }
  }

  knockback(enemy, distance) {
    enemy.y = Math.max(115, enemy.y - distance);
    enemy.previousX = enemy.x;
    enemy.previousY = enemy.y;
  }

  skillHit(enemy, shot) {
    if (shot.skill.id === 'needle' && this.calibrated('needle', 2)) {
      this.blast(targetPoint(enemy), { ...shot, damage: shot.damage * (this.calibrated('needle', 10) ? 1 : .35),
        secondary: true, excludeId: enemy.id });
    }
    const rebound = this.trait('arc-rebound') + Number(this.calibrated('arc', 6));
    if (shot.skill.id === 'arc' && rebound && this.random() < .10 * rebound) {
      const origin = targetPoint(enemy);
      const skill = skillById.arc;
      const targets = this.enemies.filter((target) => target !== enemy && canHit(skill, target));
      const first = targets.find((target) => Math.hypot(target.x - origin.x, aimY(target) - origin.y) <= skill.radius);
      if (first) this.fire({ ...this.buildShot(skill, { level: 1 }), origin, secondary: true }, first, targets);
    }
    if (shot.skill.id === 'vortex' && this.trait('vortex-gust') && ++this.vortexHits >= 10) {
      this.vortexHits = 0;
      const from = targetPoint(enemy);
      const gust = { ...shot, skill: { ...shot.skill, mode: 'pierce', size: .6 },
        damage: this.buildShot(skillById.rifle).damage * .30 * this.trait('vortex-gust'), secondary: true };
      this.projectiles.push({ ...from, vx: 0, vy: -395, shot: gust, hit: new Set(), pierce: 2, age: 0, distanceLeft: 270 });
    }
  }

  skillKill(enemy, skill, secondary) {
    if (enemy.spec.rank !== 'normal' && this.trait('wall-heal')) {
      this.hp = Math.min(this.maxHP, this.hp + Math.round(this.maxHP * .10 * this.trait('wall-heal')));
    }
    if (skill.id === 'needle' && this.trait('needle-reset')) {
      const multiplier = Math.max(.5, 1 - .04 * this.trait('needle-reset'));
      for (const weapon of Object.values(this.loadout)) weapon.cooldown *= multiplier;
    }
    if (skill.id === 'crawler' && this.trait('crawler-cycle')) {
      const previous = this.crawlerReduction();
      this.crawlerKills += 1;
      const crawler = this.loadout.crawler;
      if (crawler && crawler.cooldown > 0) {
        const ratio = (1 - this.crawlerReduction()) / (1 - previous);
        crawler.cooldown *= ratio;
        crawler.cycle *= ratio;
      }
    }
    if (skill.id === 'lance' && !secondary && this.calibrated('lance', 6)) {
      const origin = targetPoint(enemy);
      const target = this.enemies.find((target) => canHit(skill, target) && Math.hypot(target.x - origin.x, aimY(target) - origin.y) <= 160);
      if (target) {
        this.events.push({ kind: 'beam', skill: skill.id, element: skill.element, ...targetPoint(target), from: origin, link: 0, targetId: target.id });
        this.impact(target, { ...this.buildShot(skill), secondary: true });
      }
    }
    const field = this.trait('arc-field') + Number(this.calibrated('arc', 2));
    if (skill.id === 'arc' && !secondary && field) {
      const shot = this.buildShot(skill, { level: 1 });
      this.zones.push({ ...targetPoint(enemy), shot: { ...shot, radius: 82, duration: 1, secondary: true, damage: shot.damage * .35 * field },
        tick: .06, life: 1 });
    }
  }

  hurt(enemy, damage, skill, crit, kind = 'hit', angle, secondary = false) {
    const { id, element } = skill;
    const normalResistance = enemy.spec.resist[element] ?? 1;
    const resistance = id === 'ember' && normalResistance === 0 && this.calibrated(id, emberCore.pierceImmunity) ? 1 : normalResistance;
    if (!resistance && (enemy.armor > 0 || !enemy.maxArmor)) return 0;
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
    if (enemy.hp > 0) return dealt;
    this.xp += enemy.spec.xp;
    this.kills += 1;
    this.events.push({ kind: 'death', ...targetPoint(enemy), element, color: enemy.spec.color, size: enemy.size });
    this.skillKill(enemy, skill, secondary);
    if (enemy.spec.splitInto && !(id === 'beam' && this.calibrated('beam', 6))) {
      this.events.push({ kind: 'split', ...targetPoint(enemy), size: enemy.size });
      for (const [index, id] of enemy.spec.splitInto.entries()) {
        const offset = (index - .5) * 52;
        this.spawn(id, clamp(enemy.x + offset, 35, WIDTH - 35), enemy.y - 30, enemy.waveIndex);
      }
    }
    return dealt;
  }

  checkLevel() {
    if (this.state !== 'playing' || this.xp < this.xpTarget) return;
    this.xp -= this.xpTarget;
    this.level++;
    this.xpTarget = xpTarget(this.level);
    const choices = [];
    const rifle = this.loadout.rifle;
    const rifleCards = rifle ? [...this.rifle.perks, fireRiflePerk] : [];
    for (const node of rifleCards) {
      if (this.riflePerks.has(node.id) || (node.element && this.rifleElement)) continue;
      if (node.prerequisite && !rifle.evolved && !this.riflePassives.has(node.prerequisite)) continue;
      const spec = elementalRifles[node.element] ?? skillById.rifle;
      choices.push({ type: 'rifle-perk', perk: node.id, spec, icon: node.icon, name: node.name, text: node.text });
    }
    for (const spec of skills) {
      const weapon = this.loadout[spec.id];
      const prerequisite = spec.requires && !this.loadout[spec.requires];
      if (!weapon && !prerequisite && spec.unlock <= this.level && Object.keys(this.loadout).length < WEAPON_SLOTS) {
        choices.push({ type: 'learn', spec, name: spec.name, text: spec.description });
      } else if (weapon && weapon.level < spec.maxLevel) {
        const next = { ...weapon, level: weapon.level + 1 };
        const faster = this.cooldownFor(spec, next) < this.cooldownFor(spec, weapon);
        choices.push({ type: 'level', spec, name: spec.name, text: `升至 Lv.${next.level} · 提高伤害${faster ? '与攻速' : ''}` });
      } else if (weapon && !weapon.evolved) {
        const text = spec.id === 'rifle'
          ? `增加穿透与连发。连发额外子弹造成 ${this.riflePassives.has('burst-plus') ? 100 : riflePerkEffects.extraRoundDamage * 100}% 伤害。`
          : spec.upgrade;
        choices.push({ type: 'evolve', spec, name: spec.name, text });
      }
      const freePressure = spec.id === 'ember' && this.calibrated(spec.id, emberCore.freePressure);
      const canModify = weapon && !weapon.doctrine && (!weapon.overcharged || freePressure);
      if (weapon && spec.id === 'ember' && !weapon.overcharged && this.calibrated(spec.id, emberCore.pressure.level)
          && (freePressure || (weapon.evolved && canModify))) {
        choices.push({ type: 'overcharge', spec, name: emberPressure.name, text: emberPressure.description });
      }
      if (canModify && weapon.level >= 2) {
        const { focused, wide } = tactics;
        choices.push({ type: 'focused', spec, name: spec.name + ' · ' + focused.label, text: focused.description });
        if (spec.id !== 'lance') {
          const rifle = spec.id === 'rifle';
          const text = rifle
            ? `每次齐射额外发射一枚子弹，造成 ${this.riflePassives.has('salvo-plus') ? 100 : riflePerkEffects.extraRoundDamage * 100}% 伤害。`
            : spec.mode === 'salvo' ? wide.salvoDescription : wide.description;
          choices.push({ type: 'wide', spec, name: spec.name + ' · ' + (rifle ? '齐射' : wide.label), text });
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
    if (type === 'rifle-perk') {
      this.riflePerks.add(choice.perk);
      if (spec.element !== 'kinetic') this.rifleElement = spec.element;
    }
    if (type === 'learn') this.loadout[spec.id] = { level: 1, cooldown: .16, doctrine: '', evolved: false };
    if (type === 'level') this.loadout[spec.id].level++;
    if (type === 'evolve') {
      this.loadout[spec.id].level++;
      this.loadout[spec.id].evolved = true;
    }
    if (type === 'focused' || type === 'wide') this.loadout[spec.id].doctrine = type;
    if (type === 'overcharge') this.loadout[spec.id].overcharged = true;
    if (type === 'repair') this.hp = Math.min(this.maxHP, this.hp + Math.round(this.maxHP * choice.value));
    if (type === 'power') this.stats.power += choice.value;
    if (type === 'cooldown') this.stats.cooldown = Math.min(.56, this.stats.cooldown + choice.value);
    this.offer = [];
    this.state = 'playing';
    this.checkLevel();
  }
}
