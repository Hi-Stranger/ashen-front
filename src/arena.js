import { Application, Assets, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { DEFENSE, elements, flightHeight, skillById, skillTriggerLine, WIDTH, HEIGHT, SCOUT } from './config.js';
import { burstLifetime, drawBurst, drawZone } from './combat-effects.js';
import { drawDrop, drawProjectile } from './combat-projectiles.js';
import { scoutArt, scoutPose, scoutTurn } from './scout-art.js';

const asset = (name) => import.meta.env.BASE_URL + 'art/' + name;

function scoutMuzzle(pose) {
  const { origin, pivot, muzzleY, scale } = scoutArt;
  const reach = (pivot.y - muzzleY) * scale;
  const turn = scoutTurn(pose);
  return {
    x: SCOUT.x + Math.sin(turn) * reach,
    y: SCOUT.y + (pivot.y - origin.y) * scale - Math.cos(turn) * reach,
  };
}

function drawRange(g, skill) {
  g.clear();
  if (!skill) return;
  const top = Math.max(0, skillTriggerLine(skill), SCOUT.y - skill.range);
  const left = [];
  const right = [];
  for (let i = 0; i <= 32; i++) {
    const y = top + (DEFENSE - top) * i / 32;
    const width = Math.sqrt(Math.max(0, skill.range ** 2 - (SCOUT.y - y) ** 2));
    left.push([Math.max(0, SCOUT.x - width), y]);
    right.unshift([Math.min(WIDTH, SCOUT.x + width), y]);
  }
  const color = elements[skill.element].color;
  g.poly([...left, ...right].flat()).fill({ color, alpha: .11 }).stroke({ color, width: 2, alpha: .75 });
  const [startX] = left[0];
  const [endX] = right.at(-1);
  for (let x = startX; x < endX; x += 24) {
    g.moveTo(x, top).lineTo(Math.min(endX, x + 13), top).stroke({ color, width: 4, alpha: .95 });
  }
}

function actor(enemy, art) {
  const sprite = new Container();
  const footing = new Container();
  const foreground = new Container();
  const forms = art.data.variants?.[enemy.spec.id];
  const form = forms ? forms[Math.floor(enemy.phase * 100) % forms.length] : enemy.spec.id;
  const frames = art.animations[form];
  const visual = art.data.enemyVisuals?.[form];
  const airborne = Boolean(enemy.spec.airborne);
  const timed = airborne || visual?.timed;
  const body = new Sprite({ texture: frames[0], anchor: .5 });
  const shadow = new Sprite({ texture: art.textures['contact-shadow'], anchor: .5, y: 22,
    width: visual?.shadowWidth ?? 64, alpha: airborne ? .72 : timed ? .68 : 1 });
  footing.addChild(shadow);
  if (enemy.spec.rank !== 'normal') {
    footing.addChild(new Graphics().ellipse(0, 23, 30, 13)
      .stroke({ color: enemy.spec.color, width: 1.6, alpha: .82 }));
  }
  const health = new Graphics().roundRect(0, 0, 38, 4, 1).fill('#d38f69');
  const barY = (visual?.top ?? -31) - 7;
  health.position.set(-19, barY + 1);
  foreground.addChild(body, new Graphics().roundRect(-20, barY, 40, 6, 1).fill('#242929'), health);
  let armor, armorMeter;
  if (enemy.maxArmor) {
    armor = new Container();
    armorMeter = new Graphics().rect(0, 0, 38, 3).fill('#a7d8e0');
    armorMeter.position.set(-19, barY - 5);
    const plates = new Graphics();
    for (const side of [-1, 1]) {
      plates.poly([side*17,-14,side*27,-16,side*32,-9,side*28,9,side*21,12,side*17,5])
        .fill('#596f76').stroke({ color: '#b7dce0', width: 1.6 });
    }
    armor.addChild(plates, new Graphics().rect(-20, barY - 6, 40, 5).fill('#23292d'), armorMeter);
    foreground.addChild(armor);
  }
  if (airborne) {
    foreground.addChild(new Graphics().poly([22, barY + 5, 28, barY - 1, 34, barY + 5]).fill('#bcf3f9'));
    footing.scale.set(enemy.size);
  } else sprite.addChild(footing);
  sprite.addChild(foreground);
  sprite.scale.set(enemy.size);
  return { sprite, footing, foreground, body, health, armor, armorMeter, frames, airborne, timed, travel: enemy.phase * 8, previousY: enemy.y };
}

export async function createArena(host, run, skin, onFrame, onSound) {
  const app = new Application();
  let art;
  let scoutTexture;
  try {
    await app.init({
      width: WIDTH, height: HEIGHT, backgroundColor: '#282a24', antialias: true,
      preference: ['webgl', 'canvas'], autoStart: false,
    });
    const [terrain, combat, scout] = await Promise.all([
      Assets.load(asset(`sector-${Number(run.stage.region.code)}.webp`)),
      Assets.load(asset('combat.json')),
      Assets.load(asset(`scout-battle-${skin[0]}.webp`)),
    ]);
    art = combat;
    scoutTexture = scout;
    app.stage.addChild(new Sprite(terrain));
  } catch (error) {
    if (app.renderer) app.destroy(true, { children: true });
    throw error;
  }
  const ground = new Graphics();
  const range = new Graphics();
  const airShadows = new Container();
  const actors = new Container({ sortableChildren: true });
  const flyers = new Container({ sortableChildren: true });
  const { frameSize, columns, steps, origin, scale } = scoutArt;
  const poses = Array.from({ length: steps + 1 }, (_, index) => new Texture({
    source: scoutTexture.source,
    frame: new Rectangle(index % columns * frameSize, Math.floor(index / columns) * frameSize, frameSize, frameSize),
  }));
  let pose = scoutPose(run.angle);
  const scout = new Sprite({
    x: SCOUT.x, y: SCOUT.y, texture: poses[pose],
    anchor: { x: origin.x / 128, y: origin.y / 128 }, scale: scale * 128 / frameSize,
  });
  const groundProjectiles = new Graphics();
  const effects = new Graphics();
  const labels = new Container();
  app.stage.addChild(range, ground, airShadows, actors, scout, groundProjectiles, flyers, effects, labels);
  app.canvas.setAttribute('aria-label', '俯视角战场');
  host.replaceChildren(app.canvas);
  const sprites = new Map();
  const floaters = [];
  let bursts = [];
  let frame = 0;

  function present(dt) {
    const alive = new Set();
    for (const enemy of run.enemies) {
      if (enemy.hp <= 0) continue;
      alive.add(enemy.id);
      let view = sprites.get(enemy.id);
      if (!view) {
        view = actor(enemy, art);
        sprites.set(enemy.id, view);
        if (view.airborne) {
          airShadows.addChild(view.footing);
          flyers.addChild(view.sprite);
        } else actors.addChild(view.sprite);
      }
      view.travel += Math.max(0, enemy.y - view.previousY);
      view.previousY = enemy.y;
      const stopped = enemy.stun > 0 || enemy.freeze > 0;
      const pose = Math.floor(view.timed && !stopped ? run.time * 13 + enemy.phase : view.travel / (7 * enemy.size)) % view.frames.length;
      view.body.texture = view.frames[pose];
      view.sprite.position.set(enemy.x, enemy.y);
      view.sprite.zIndex = enemy.y;
      if (view.airborne) {
        view.footing.position.set(enemy.x, enemy.y);
        view.foreground.y = -flightHeight(enemy) / enemy.size + Math.sin(run.time * 6 + enemy.phase) * 3;
      }
      view.body.tint = enemy.stun > 0 ? 0xcfb4ff : enemy.flash > 0 ? 0xffdfba : enemy.freeze > 0 || enemy.slow > 0 ? 0xaeefff : enemy.burn > 0 ? 0xffa881 : 0xffffff;
      view.health.scale.x = Math.max(0, enemy.hp / enemy.maxHP);
      if (enemy.maxArmor) {
        view.armor.visible = enemy.armor > 0;
        view.armorMeter.scale.x = enemy.armor / enemy.maxArmor;
      }
    }
    for (const [id, view] of sprites) {
      if (alive.has(id)) continue;
      view.sprite.destroy({ children: true });
      if (view.airborne) view.footing.destroy({ children: true });
      sprites.delete(id);
    }
    ground.clear();
    groundProjectiles.clear();
    effects.clear();
    for (const enemy of run.enemies) {
      const view = sprites.get(enemy.id);
      if (!view) continue;
      const { x, y } = enemy;
      const centerY = y + view.foreground.y * enemy.size;
      if (enemy.stun > 0) {
        effects.moveTo(x - 9, centerY - 7).lineTo(x - 2, centerY - 15).lineTo(x + 2, centerY - 5)
          .lineTo(x + 9, centerY - 15).stroke({ color: '#e5caff', width: 2.2 });
      }
      if (enemy.burn > 0) {
        const tip = 13 + Math.sin(run.time * 16 + enemy.phase) * 4;
        effects.poly([x - 7, centerY + 10, x - 5, centerY - 2, x, centerY + 2,
          x + 3, centerY - tip, x + 7, centerY + 2, x + 6, centerY + 10]).fill({ color: '#ff9b4e', alpha: .8 });
      }
    }
    for (const zone of run.zones) {
      if (zone.shot.skill.id === 'drop') {
        drawDrop(effects, zone);
      } else drawZone(ground, zone.shot.skill.groundOnly ? groundProjectiles : effects, zone, run.time);
    }
    for (const shot of run.projectiles) {
      drawProjectile(shot.shot.skill.groundOnly ? groundProjectiles : effects, shot);
    }
    let sound;
    let hitBursts = bursts.reduce((count, burst) => count + Number(burst.kind === 'hit'), 0);
    for (const e of run.events) {
      const primaryBeam = e.kind === 'beam' && !e.link;
      let muzzle;
      if (e.kind === 'fire' || primaryBeam) {
        const angle = primaryBeam ? Math.atan2(e.y - e.from.y, e.x - e.from.x) : e.angle;
        pose = scoutPose(angle);
        muzzle = scoutMuzzle(pose);
      }
      if ((e.kind === 'hit' || e.kind === 'burn') && floaters.length < 32) {
        const text = new Text({ text: e.crit ? `✦ ${e.damage}` : String(e.damage),
          style: { fontFamily: 'Arial', fontSize: e.kind === 'burn' ? 18 : e.crit ? 31 : 24, fontWeight: '800',
            fill: e.crit ? '#ffd281' : elements[e.element].color, stroke: { color: '#252522', width: 3 } } });
        text.anchor.set(.5);
        text.position.set(e.x, e.y - 31);
        labels.addChild(text);
        floaters.push({ text, life: .56 });
      }
      if (e.kind === 'hit' && hitBursts < 64) {
        bursts.push({ ...e, ttl: burstLifetime(e), age: 0 });
        hitBursts++;
      } else if (['fire', 'deploy', 'beam', 'blast', 'death', 'wall', 'armor', 'split'].includes(e.kind)) {
        bursts.push({ ...e, muzzle, ttl: burstLifetime(e), age: 0 });
      }
      if (e.kind === 'fire') {
        sound ??= 'fire';
      } else if (e.kind === 'deploy') {
        sound ??= 'fire';
      } else if (primaryBeam) {
        if (e.element === 'shock' && (!sound || sound === 'fire')) sound = 'shock';
      } else if (e.kind === 'blast') {
        if (e.skill === 'drop' || e.skill === 'ember') sound = 'explosion';
        else if (!sound || sound === 'fire') sound = 'blast';
      } else if (e.kind === 'wall' || e.kind === 'boss') {
        sound ??= e.kind;
      }
    }
    if (sound) onSound(sound);
    scout.texture = poses[pose];
    for (const b of bursts) {
      const view = sprites.get(b.targetId);
      const target = view && { x: view.sprite.x, y: view.sprite.y + view.foreground.y * view.sprite.scale.y };
      drawBurst(skillById[b.skill]?.groundOnly ? groundProjectiles : effects, b, target);
      b.age += dt;
    }
    bursts = bursts.filter((b) => b.age < b.ttl);
    for (let i = floaters.length - 1; i >= 0; i--) {
      const item = floaters[i];
      item.life -= dt;
      item.text.y -= 49 * dt;
      item.text.alpha = Math.max(0, item.life / .56);
      if (item.life <= 0) {
        item.text.destroy();
        floaters.splice(i, 1);
      }
    }
  }

  present(0);
  app.render();
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, .065);
    onFrame(dt, frame++ % 6 === 0, ticker.FPS);
    present(run.state === 'paused' || run.state === 'selecting' ? 0 : dt);
    run.events.length = 0;
  });
  app.start();
  return {
    renderer: app.renderer.name,
    previewRange(skill) { drawRange(range, skill); },
    resetEffects() {
      bursts = [];
      pose = scoutPose(run.angle);
      for (const { text } of floaters) text.destroy();
      floaters.length = 0;
    },
    destroy() {
      app.destroy(true, { children: true });
      for (const texture of poses) texture.destroy();
    },
  };
}
