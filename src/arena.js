import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';
import { elements, flightHeight, skillById, WIDTH, HEIGHT, TURRET } from './config.js';
import { burstLifetime, drawBurst, drawZone } from './combat-effects.js';
import { drawDrop, drawProjectile } from './combat-projectiles.js';

const asset = (name) => import.meta.env.BASE_URL + 'art/' + name;

function actor(enemy, art) {
  const sprite = new Container();
  const footing = new Container();
  const foreground = new Container();
  const frames = art.animations[enemy.spec.id];
  const visual = art.data.enemyVisuals?.[enemy.spec.id];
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
  if (airborne) {
    foreground.addChild(new Graphics().poly([22, barY + 5, 28, barY - 1, 34, barY + 5]).fill('#bcf3f9'));
    footing.scale.set(enemy.size);
  } else sprite.addChild(footing);
  sprite.addChild(foreground);
  sprite.scale.set(enemy.size);
  return { sprite, footing, foreground, body, health, frames, airborne, timed, travel: enemy.phase * 8, previousY: enemy.y };
}

function turret(color, { textures }) {
  const container = new Container({ x: TURRET.x, y: TURRET.y });
  const base = new Sprite({ texture: textures['turret-base'], anchor: .5 });
  const swivel = new Container();
  const barrel = new Container();
  barrel.pivot.set(31, 32);
  barrel.addChild(
    new Sprite(textures['turret-head']),
    new Sprite({ texture: textures['turret-accent'], tint: color }),
  );
  swivel.addChild(barrel);
  container.addChild(base, swivel);
  return { container, swivel, barrel };
}

export async function createArena(host, run, skin, onFrame, onSound) {
  const app = new Application();
  let art;
  try {
    await app.init({
      width: WIDTH, height: HEIGHT, backgroundColor: '#282a24', antialias: true,
      preference: ['webgl', 'canvas'], autoStart: false,
    });
    const [terrain, combat] = await Promise.all([
      Assets.load(asset(`sector-${Number(run.stage.region.code)}.webp`)),
      Assets.load(asset('combat.json')),
    ]);
    art = combat;
    app.stage.addChild(new Sprite(terrain));
  } catch (error) {
    if (app.renderer) app.destroy(true, { children: true });
    throw error;
  }
  const ground = new Graphics();
  const airShadows = new Container();
  const actors = new Container({ sortableChildren: true });
  const flyers = new Container({ sortableChildren: true });
  const artillery = turret(skin[2], art);
  const groundProjectiles = new Graphics();
  const effects = new Graphics();
  const labels = new Container();
  app.stage.addChild(ground, airShadows, actors, artillery.container, groundProjectiles, flyers, effects, labels);
  app.canvas.setAttribute('aria-label', '俯视角战场');
  host.replaceChildren(app.canvas);
  const sprites = new Map();
  const floaters = [];
  let bursts = [];
  let recoil = 0;
  let aim = run.angle;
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
      const pose = Math.floor(view.timed ? run.time * 13 + enemy.phase : view.travel / (7 * enemy.size)) % view.frames.length;
      view.body.texture = view.frames[pose];
      view.sprite.position.set(enemy.x, enemy.y);
      view.sprite.zIndex = enemy.y;
      if (view.airborne) {
        view.footing.position.set(enemy.x, enemy.y);
        view.foreground.y = -flightHeight(enemy) / enemy.size + Math.sin(run.time * 6 + enemy.phase) * 3;
      }
      view.body.tint = enemy.flash > 0 ? 0xffdfba : enemy.freeze > 0 || enemy.slow > 0 ? 0xaeefff : enemy.burn > 0 ? 0xffa881 : 0xffffff;
      view.health.scale.x = Math.max(0, enemy.hp / enemy.maxHP);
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
    for (const zone of run.zones) {
      if (zone.shot.skill.id === 'drop') {
        if (zone.tick <= .58) drawDrop(effects, zone);
      } else drawZone(ground, zone.shot.skill.groundOnly ? groundProjectiles : effects, zone, run.time);
    }
    for (const shot of run.projectiles) {
      drawProjectile(shot.shot.skill.groundOnly ? groundProjectiles : effects, shot);
    }
    let sound;
    let hitBursts = bursts.reduce((count, burst) => count + Number(burst.kind === 'hit'), 0);
    for (const e of run.events) {
      if (e.kind === 'hit' && floaters.length < 32) {
        const text = new Text({ text: e.crit ? `✦ ${e.damage}` : String(e.damage),
          style: { fontFamily: 'Arial', fontSize: e.crit ? 31 : 24, fontWeight: '800',
            fill: e.crit ? '#ffd281' : elements[e.element].color, stroke: { color: '#252522', width: 3 } } });
        text.anchor.set(.5);
        text.position.set(e.x, e.y - 31);
        labels.addChild(text);
        floaters.push({ text, life: .56 });
      }
      if (e.kind === 'hit' && hitBursts < 64) {
        bursts.push({ ...e, ttl: burstLifetime(e), age: 0 });
        hitBursts++;
      } else if (e.kind === 'fire' || e.kind === 'deploy' || e.kind === 'beam' || e.kind === 'blast' || e.kind === 'death' || e.kind === 'wall') {
        bursts.push({ ...e, ttl: burstLifetime(e), age: 0 });
      }
      if (e.kind === 'fire') {
        recoil = e.skill === 'ember' ? 12 : 7;
        aim = e.angle;
        sound ??= 'fire';
      } else if (e.kind === 'deploy') {
        sound ??= 'fire';
      } else if (e.kind === 'beam' && !e.link) {
        aim = Math.atan2(e.y - e.from.y, e.x - e.from.x);
        if (e.element === 'shock' && (!sound || sound === 'fire')) sound = 'shock';
      } else if (e.kind === 'blast') {
        if (e.skill === 'drop' || e.skill === 'ember') sound = 'explosion';
        else if (!sound || sound === 'fire') sound = 'blast';
      } else if (e.kind === 'wall' || e.kind === 'boss') {
        sound ??= e.kind;
      }
    }
    if (sound) onSound(sound);
    artillery.swivel.rotation = aim;
    artillery.barrel.x = -recoil;
    for (const b of bursts) {
      const view = sprites.get(b.targetId);
      const target = view && { x: view.sprite.x, y: view.sprite.y + view.foreground.y * view.sprite.scale.y };
      drawBurst(skillById[b.skill]?.groundOnly ? groundProjectiles : effects, b, recoil, target);
      b.age += dt;
    }
    recoil = Math.max(0, recoil - dt * 64);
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
    onFrame(dt, frame++ % 6 === 0);
    present(run.state === 'paused' || run.state === 'selecting' ? 0 : dt);
    run.events.length = 0;
  });
  app.start();
  return {
    renderer: app.renderer.name,
    destroy() { app.destroy(true, { children: true }); },
  };
}
