import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';
import { elements, WIDTH, HEIGHT, TURRET } from './config.js';

const asset = (name) => import.meta.env.BASE_URL + 'art/' + name;
const MUZZLE_DISTANCE = 89;

function actor(enemy, art) {
  const sprite = new Container();
  const frames = art.animations[enemy.spec.id];
  const body = new Sprite({ texture: frames[0], anchor: .5 });
  const shadow = new Sprite({ texture: art.textures['contact-shadow'], anchor: .5, y: 22 });
  sprite.addChild(shadow);
  if (enemy.spec.rank !== 'normal') {
    sprite.addChild(new Graphics().ellipse(0, 23, 30, 13)
      .stroke({ color: enemy.spec.color, width: 1.6, alpha: .82 }));
  }
  const health = new Graphics().roundRect(0, 0, 38, 4, 1).fill('#d38f69');
  health.position.set(-19, -37);
  sprite.addChild(body, new Graphics().roundRect(-20, -38, 40, 6, 1).fill('#242929'), health);
  sprite.scale.set(enemy.size);
  return { sprite, body, health, frames, travel: enemy.phase * 8, previousY: enemy.y };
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
  const actors = new Container({ sortableChildren: true });
  const artillery = turret(skin[2], art);
  const effects = new Graphics();
  const labels = new Container();
  app.stage.addChild(ground, actors, artillery.container, effects, labels);
  app.canvas.setAttribute('aria-label', '俯视角战场');
  host.replaceChildren(app.canvas);
  const sprites = new Map();
  const floaters = [];
  let bursts = [];
  let recoil = 0;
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
        actors.addChild(view.sprite);
      }
      view.travel += Math.max(0, enemy.y - view.previousY);
      view.previousY = enemy.y;
      const pose = Math.floor(view.travel / (7 * enemy.size)) % view.frames.length;
      view.body.texture = view.frames[pose];
      view.sprite.position.set(enemy.x, enemy.y);
      view.sprite.zIndex = enemy.y;
      view.body.tint = enemy.flash > 0 ? 0xffdfba : enemy.freeze > 0 || enemy.slow > 0 ? 0xaeefff : enemy.burn > 0 ? 0xffa881 : 0xffffff;
      view.health.scale.x = Math.max(0, enemy.hp / enemy.maxHP);
    }
    for (const [id, view] of sprites) {
      if (alive.has(id)) continue;
      view.sprite.destroy({ children: true });
      sprites.delete(id);
    }
    artillery.swivel.rotation = run.angle;
    ground.clear();
    for (const zone of run.zones) {
      const color = elements[zone.shot.skill.element].color;
      ground.circle(zone.x, zone.y, zone.shot.radius).fill({ color, alpha: .08 })
        .circle(zone.x, zone.y, zone.shot.radius).stroke({ color, width: 2.5, alpha: .42 });
    }
    effects.clear();
    for (const shot of run.projectiles) {
      const color = elements[shot.shot.skill.element].color;
      const fast = shot.shot.skill.mode === 'pierce';
      effects.moveTo(shot.x - shot.vx * .023, shot.y - shot.vy * .023).lineTo(shot.x, shot.y)
        .stroke({ width: fast ? 11 : 5, color, alpha: .61 })
        .circle(shot.x, shot.y, fast ? 7 : 4).fill('#ffe7b5');
    }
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
      if (e.kind !== 'wave' && e.kind !== 'boss') {
        bursts.push({ ...e, ttl: e.kind === 'death' ? .46 : e.kind === 'blast' ? .44 : .16, age: 0 });
      }
      if (e.kind === 'fire') recoil = 7;
      if (e.kind === 'fire' || e.kind === 'wall' || e.kind === 'blast' || e.kind === 'boss') onSound(e.kind);
    }
    artillery.barrel.x = -recoil;
    recoil = Math.max(0, recoil - dt * 64);
    for (const b of bursts) {
      b.age += dt;
      const alpha = Math.max(0, 1 - b.age / b.ttl);
      const color = b.color ?? elements[b.element]?.color ?? '#ff8057';
      if (b.from) {
        effects.moveTo(b.from.x, b.from.y).lineTo(b.x,b.y).stroke({ color, width: 8, alpha: alpha * .63 })
          .moveTo(b.from.x, b.from.y).lineTo(b.x,b.y).stroke({ color: '#fff0cf', width: 2, alpha });
      }
      if (b.radius) effects.circle(b.x, b.y, b.radius * (1 - alpha * .6)).stroke({ color, width: 4 + alpha * 5, alpha });
      if (b.kind === 'fire') {
        const x = TURRET.x + Math.cos(b.angle) * (MUZZLE_DISTANCE - recoil);
        const y = TURRET.y + Math.sin(b.angle) * (MUZZLE_DISTANCE - recoil);
        effects.circle(x,y,21*alpha).fill({ color,alpha: alpha*.38 }).circle(x,y,9*alpha).fill({ color:'#fff4be', alpha });
      }
      if (b.kind === 'death' || b.kind === 'wall') {
        for (let n = 0; n < 8; n++) {
          const length = 18 + b.age * (85 + n * 8);
          const a = n * 2.381 + b.x;
          effects.circle(b.x + Math.cos(a) * length, b.y + Math.sin(a) * length, 1 + alpha * 3).fill({ color, alpha });
        }
      }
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
