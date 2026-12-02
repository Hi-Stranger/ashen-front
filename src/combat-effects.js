import { elements, SCOUT } from './config.js';
import { TAU, arc, line, noise, stamp, star } from './combat-drawing.js';

const lightning = '#a996ff';
const ice = '#8deaff';

function flame(g, x, y, height, lean, alpha) {
  g.poly([x-8,y,x-11,y-height*.37,x+lean*.4-5,y-height*.35,x+lean,y-height,x+lean*.6+8,y-height*.43,x+9,y-height*.18,x+6,y])
    .fill({ color: '#f06a36', alpha });
  g.poly([x-5,y,x+lean*.6,y-height*.58,x+5,y-height*.28,x+4,y]).fill({ color: '#ffd783', alpha });
}

function crystal(g, x, y, height, alpha) {
  g.poly([x-7,y,x-7,y-height*.57,x+1,y-height,x+8,y-height*.56,x+8,y])
    .fill({ color: '#529bb9', alpha });
  g.poly([x-5,y-height*.57,x+1,y-height,x+3,y-1,x-3,y+1])
    .fill({ color: '#d0f8ff', alpha });
}

export function drawZone(ground, air, zone, time) {
  const { x, y, shot: { skill, radius }, life } = zone;
  if (skill.id === 'drop') return;
  const age = zone.shot.duration - life;
  const opacity = Math.min(1, life * 2);
  const growth = Math.min(1, .23 + age * 3.6);
  const extent = radius * growth;
  if (skill.id === 'arc') {
    ground.circle(x, y, extent).fill({ color: '#6f66d8', alpha: opacity * .18 })
      .stroke({ color: lightning, width: 2, alpha: opacity * .65 });
    for (let n = 0; n < 4; n += 1) {
      const angle = n * TAU / 4 + time * 3;
      const dx = Math.cos(angle) * extent;
      const dy = Math.sin(angle) * extent;
      air.moveTo(x, y).lineTo(x + dx * .52 - dy * .14, y + dy * .52 + dx * .14).lineTo(x + dx, y + dy)
        .stroke({ color: '#e2ddff', width: 2, alpha: opacity * .85 });
    }
    return;
  }
  if (skill.id === 'vortex') {
    for (let n = 0; n < 3; n++) {
      const a = time * 3 + n * TAU / 3;
      arc(ground, x, y, extent * .77, a, a + .74, '#bbd2af', 3, opacity * .34);
    }
    for (let n = 0; n < 4; n++) {
      for (let step = 0; step <= 26; step++) {
        const t = step / 26;
        const a = time * 5 + n * TAU / 4 + t * 6.8;
        const r = extent * (.12 + t * t * .78);
        const px = x + Math.sin(t * 2) * extent * .15 + Math.cos(a) * r;
        const py = y - t * extent * .98 + Math.sin(a) * r * .46;
        if (step) air.lineTo(px, py);
        else air.moveTo(px, py);
      }
      air.stroke({ color: n % 2 ? '#e1f7dd' : '#88ba9a', width: n % 2 ? 3 : 8, alpha: opacity * (n % 2 ? .67 : .48) });
    }
    for (let n = 0; n < 9; n++) {
      const a = time * (3 + n * .25) + n * 2.38;
      const r = extent * (.28 + noise(n) * .69);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * .83 - r * .22;
      stamp(air, px, py, a)([[6,0],[0,-3],[-6,0],[0,3]], '#d5bb83', undefined, opacity * .74);
    }
    return;
  }
  if (skill.id === 'pitch') {
    for (let n = 0; n < 16; n++) {
      const a = n * 2.39996;
      const r = extent * (.19 + .76 * noise(n + x));
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      const rise = (age * (1 + noise(n)) + noise(n + x)) % 1;
      const h = (15 + 29 * (.5 + .5 * Math.sin(time * 12 + n))) * growth;
      ground.ellipse(px, py + 1, 20 + noise(n) * 9, 10).fill({ color: '#4a2922', alpha: opacity * .52 });
      flame(ground, px, py, h, Math.sin(time * 7 + n) * 11, opacity * .86);
      line(air, px + rise * 8, py - h - rise * 18, px + rise * 10, py - h - rise * 22,
        '#ffd087', 2, opacity * (1 - rise) * .81);
    }
    return;
  }
  for (let n = 0; n < 16; n++) {
    const a = n * 2.39996;
    const r = extent * (.22 + .72 * noise(n + x));
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    const fall = (age * (1.2 + noise(n)) + noise(n + x)) % 1;
    if (n < 7) {
      ground.ellipse(px + Math.sin(time * 2 + a) * 14, py, 29, 12).fill({ color: '#a9eaf5', alpha: opacity * .14 });
      crystal(ground, px, py, (12 + noise(n + 33) * 18) * growth, opacity * .82);
    }
    const fx = px - (1 - fall) * 19;
    const fy = py - (1 - fall) * 55;
    stamp(air, fx, fy, 1.24)([[-8,0],[0,-2.5],[7,0],[0,2.5]], '#dcfaff', undefined, opacity * .80);
  }
}

function drawBolt(g, burst, alpha, width) {
  const { x, y, from, age } = burst;
  const dx = x - from.x;
  const dy = y - from.y;
  const length = Math.hypot(dx, dy);
  if (!length) return;
  const nx = -dy / length;
  const ny = dx / length;
  const segments = Math.max(4, Math.min(21, Math.ceil(length / 38)));
  const phase = Math.floor(age * 24);
  const points = [{ x: from.x, y: from.y }];
  for (let n = 1; n < segments; n++) {
    const t = n / segments;
    const offset = (n % 2 ? -1 : 1) * (.27 + noise(x + y + n + phase * 17) * .73) * Math.min(33, length * .16);
    points.push({ x: from.x + dx * t + nx * offset, y: from.y + dy * t + ny * offset });
  }
  points.push({ x, y });
  for (const [color, weight, opacity] of [[lightning, 18, .21], ['#9d85ff', 8, .82], ['#f3eeff', 3, 1]]) {
    g.moveTo(from.x, from.y);
    for (const point of points.slice(1)) g.lineTo(point.x, point.y);
    g.stroke({ color, width: weight * width, alpha: alpha * opacity, join: 'round' });
  }
  for (let n = 2; n < segments; n += 4) {
    const p = points[n];
    const q = points[n + 1];
    const sign = n % 3 ? 1 : -1;
    g.moveTo(p.x, p.y).lineTo(q.x + nx * 16 * sign, q.y + ny * 16 * sign)
      .lineTo(q.x + nx * 37 * sign + dx / segments, q.y + ny * 37 * sign + dy / segments)
      .stroke({ color: '#d6cbff', width: 2, alpha: alpha * .7 });
  }
  star(g, x, y, 25 * alpha + 6, .1, '#eee7ff', alpha, 5);
}

function drawBlast(g, b, alpha) {
  const { x, y, radius, element, age, skill } = b;
  const t = Math.min(1, age / b.ttl);
  const spread = 1 - (1 - t) ** 3;
  const cold = element === 'ice';
  const heavy = skill === 'drop';
  const reach = (heavy ? .93 : .84) * radius;
  if (skill === 'pitch') {
    for (let n = 0; n < 5; n++) {
      const a = n * TAU / 5 + .4;
      const r = radius * (.13 + .58 * spread);
      flame(g, x + r * Math.cos(a), y + r * Math.sin(a), 8 + 33 * alpha, 7, alpha * .64);
    }
    return;
  }
  if (skill === 'hail') {
    for (let n = 0; n < 5; n++) {
      const a = n * TAU / 5;
      const r = radius * (.22 + .4 * spread);
      crystal(g, x + r * Math.cos(a), y + r * Math.sin(a), 31 * alpha + 7, alpha * .60);
    }
    return;
  }
  if (skill === 'vortex') {
    for (let n = 0; n < 3; n++) {
      const a = n * TAU / 3 + t * 2;
      arc(g, x, y, radius * (.24 + spread * .57), a, a + 1, '#c9ffdc', 4, alpha * .64);
    }
    return;
  }
  for (let n = 0; n < (heavy ? 17 : 12); n++) {
    const a = n * 2.39996 + x;
    const speed = .38 + noise(n + y) * .63;
    const r = (9 + spread * reach) * speed;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    const size = (cold ? 11 : 17) * speed * alpha;
    if (cold) {
      const bx = Math.cos(a) * size;
      const by = Math.sin(a) * size;
      g.poly([px+bx*2,py+by*2,px-by*.57,py+bx*.57,px-bx,py-by,px+by*.64,py-bx*.64])
        .fill({ color: n % 3 ? ice : '#e6feff', alpha });
    } else {
      g.circle(px, py - 16 * t, (heavy ? 30 : 22) * speed * (.45 + spread))
        .fill({ color: n % 3 ? '#31292a' : '#684738', alpha: alpha * (.24 + spread * .5) });
      line(g, px - Math.cos(a) * size * 1.7, py - Math.sin(a) * size * 1.7, px, py,
        n % 3 ? '#ff923c' : '#ffe29a', Math.max(1, size * .3), alpha);
    }
  }
  const flash = Math.max(0, 1 - age / (heavy ? .29 : .22));
  const core = reach * (.45 + spread * .47);
  if (!cold && flash) {
    for (let n = 0; n < 7; n++) {
      const a = n * 2.39996 + x;
      const r = core * (.33 + noise(n + y) * .24);
      g.circle(x + Math.cos(a) * r, y + Math.sin(a) * r - 8 * spread, core * (.21 + noise(n + x) * .14))
        .fill({ color: n % 3 ? '#ed6129' : '#ffa047', alpha: flash * .67 });
    }
  }
  star(g, x, y, core, x, cold ? '#69d7fe' : '#f66a26', flash * .93);
  star(g, x, y, core * .61, x + .35, cold ? '#e0fbff' : '#ffcf63', flash);
  star(g, x, y, core * .29, x - .28, '#fff5cd', flash * .95, 5);
}

function drawHit(g, b, alpha) {
  const { x, y, skill, age } = b;
  const angle = b.angle ?? Math.atan2(y - SCOUT.y, x - SCOUT.x);
  const part = stamp(g, x, y, angle);
  const distance = age * 89;
  switch (skill) {
    case 'rifle':
    case 'drone': {
      const drone = skill === 'drone';
      for (let n = -1; n <= 1; n++) {
        const d = 5 + distance;
        const side = n * d * .58;
        const tint = drone ? '#affde6' : n ? '#ffb260' : '#fff2be';
        part([[d,side],[d+13*alpha,side+n*4],[d+3,side+2]], tint, undefined, alpha);
      }
      break;
    }
    case 'needle':
    case 'beam':
    case 'lance': {
      const thermal = skill === 'beam';
      const span = 12 + distance;
      part([[-16-2*distance,0],[8,-4*alpha],[23+distance,0],[8,4*alpha]],
        thermal ? '#fff1aa' : '#eadbff', undefined, alpha);
      for (const sign of [-1, 1]) {
        part([[0,0],[8,sign*span],[6,sign*(span+13)],[2,sign*span]], thermal ? '#ff8449' : '#b19bff', undefined, alpha * .86);
      }
      break;
    }
    case 'crawler':
    case 'drop': {
      const track = skill === 'crawler';
      for (let n = 0; n < 6; n++) {
        const a = track ? angle + (n - 2.5) * .31 : n * TAU / 6;
        const d = 12 + distance * (1.2 + noise(n + x));
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d - distance * .46;
        stamp(g, px, py, a + distance * .07)([[6,0],[0,-4],[-4,-1],[-2,5]], track ? '#c4aa79' : '#ffac68', undefined, alpha);
      }
      break;
    }
    case 'shear':
    case 'vortex': {
      const spin = skill === 'shear';
      for (const side of [-1, 1]) {
        const a = angle + side * 1.45 + age * side * 8;
        arc(g, x, y - (spin ? 0 : distance), 13 + distance, a, a + (spin ? 1.55 : .68),
          '#d9ffe5', (spin ? 5 : 3) * alpha, alpha);
      }
      break;
    }
    case 'ember':
    case 'pitch':
      for (const side of [-1, 1]) flame(g, x + side * (9 + distance * .38), y + 8 - distance, 17 * alpha + 6, side * 6, alpha * .73);
      break;
    case 'rime':
    case 'hail':
      for (const side of [-1, 1]) crystal(g, x + side * (7 + distance * .49), y + 9, 20 * alpha + 4, alpha * .75);
      break;
    case 'arc':
      g.moveTo(x - 12 - distance, y + 6).lineTo(x - 5, y + 3).lineTo(x + 3, y - 5)
        .lineTo(x + 4, y + 2).lineTo(x + 17 + distance, y - 5)
        .stroke({ color: '#dfceff', width: 2.5, alpha });
      break;
  }
}

function drawLaser(g, from, x, y, age, alpha, size) {
  const angle = Math.atan2(y - from.y, x - from.x);
  const length = Math.hypot(x - from.x, y - from.y);
  const width = (5 + 15 * alpha) * size;
  const beam = stamp(g, from.x, from.y, angle);
  beam([[0,-width],[length,-width*.65],[length,width*.65],[0,width]], '#ff562e', undefined, alpha * .32);
  beam([[0,-width*.39],[length,-width*.24],[length,width*.24],[0,width*.39]], '#ff9b3e', undefined, alpha * .92);
  line(g, from.x, from.y, x, y, '#fff2ba', 5 * alpha * size, alpha);
  for (let n = 0; n < 5; n++) {
    const d = ((n / 5 + age * 2.9) % 1) * length;
    const v = (n % 2 ? -1 : 1) * width;
    beam([[d,v],[d+34,v*.77],[d+67,v*.91],[d+21,v*1.22]], '#ffd186', undefined, alpha * .75);
  }
  star(g, from.x, from.y, 31 * alpha, angle, '#ffc36d', alpha, 5);
}

function drawLance(g, from, x, y, age, alpha, size) {
  const angle = Math.atan2(y - from.y, x - from.x);
  const distance = Math.hypot(x - from.x, y - from.y);
  const part = stamp(g, x, y, angle);
  const fletching = Math.min(95, distance * .55);
  const width = alpha * size;
  part([[-distance,0],[-fletching,-15*width],[-21,-10*width],[0,0],[-21,10*width],[-fletching,15*width]],
    '#aa8dff', undefined, alpha * .72);
  part([[-distance,0],[-24,-4*width],[0,0],[-24,4*width]], '#f3eaff', undefined, alpha);
  const radius = 18 + 24 * Math.max(0, 1 - age * 6);
  for (let n = 0; n < 4; n++) {
    const a = n * TAU / 4 + age * 3;
    const bracket = stamp(g, x, y, a, size);
    bracket([[radius,-9],[radius+3,-9],[radius+3,-2],[radius+9,-2],[radius+9,1],[radius,1]], '#d7c5ff', undefined, alpha);
  }
}

const hitDuration = {
  rifle: .15, ember: .24, rime: .25, needle: .21, pitch: .22, crawler: .27, vortex: .23,
  hail: .26, beam: .26, lance: .26, drone: .16, drop: .28, shear: .23, arc: .20,
};

export function burstLifetime(event) {
  if (event.kind === 'hit') return hitDuration[event.skill];
  if (event.kind === 'deploy') return .21;
  if (event.kind === 'beam') {
    if (event.skill === 'arc') return .31 + event.link * .021;
    return event.skill === 'lance' ? .35 : .29;
  }
  if (event.kind === 'blast') {
    if (event.skill === 'drop') return .75;
    if (event.skill === 'ember' || event.skill === 'rime') return .53;
    return .26;
  }
  if (event.kind === 'death') return .38;
  if (event.kind === 'armor' || event.kind === 'split') return .43;
  return .15;
}

export function drawBurst(g, burst, target) {
  const { x, y, element, age, ttl, kind, skill } = burst;
  const alpha = Math.max(0, 1 - age / ttl);
  if (!alpha) return;
  const color = elements[element]?.color ?? '#ff8057';
  if (kind === 'beam') {
    const delay = burst.link * .021;
    if (age < delay) return;
    const fade = 1 - (age - delay) / (ttl - delay);
    let from = burst.from;
    if (!burst.link) {
      const dx = burst.muzzle.x - from.x;
      const dy = burst.muzzle.y - from.y;
      const reach = Math.min(1, Math.hypot(x - from.x, y - from.y) * .48 / Math.hypot(dx, dy));
      from = { x: from.x + dx * reach, y: from.y + dy * reach };
    }
    const size = burst.size ?? 1;
    if (skill === 'arc') drawBolt(g, { ...burst, from, age: age - delay }, fade, size);
    if (skill === 'lance') drawLance(g, from, target?.x ?? x, target?.y ?? y, age, fade, size);
    if (skill === 'beam') drawLaser(g, from, x, y, age, fade, size);
  } else if (kind === 'blast') drawBlast(g, burst, alpha);
  else if (kind === 'hit') drawHit(g, burst, alpha);
  else if (kind === 'deploy') {
    for (let n = 0; n < Math.min(6, burst.count); n++) {
      const shift = n - (Math.min(6, burst.count) - 1) * .5;
      const dx = Math.cos(burst.angle);
      const dy = Math.sin(burst.angle);
      const d = 29 + age * 188;
      const v = shift * (27 + age * 38);
      line(g, SCOUT.x + dx * d - dy * v, SCOUT.y + dy * d + dx * v,
        SCOUT.x + dx * (d-16) - dy * v, SCOUT.y + dy * (d-16) + dx * v, '#7cdbc9', 4, alpha * .69);
    }
  }
  else if (kind === 'fire') {
    const c = Math.cos(burst.angle);
    const s = Math.sin(burst.angle);
    const { x: px, y: py } = burst.muzzle;
    if (skill === 'crawler') {
      for (const sign of [-1, 1]) {
        const spread = sign * (17 + age * 65);
        g.ellipse(px - s * spread, py + c * spread, 15 + age * 48, 8 + age * 25).fill({ color: '#b59b75', alpha: alpha * .52 });
      }
    } else if (skill === 'shear') {
      arc(g, px, py, 16 + age * 100, burst.angle - 1.1, burst.angle + 1.1, '#c7f6d3', 5 * alpha, alpha);
    } else if (skill === 'needle' || skill === 'rime') {
      const muzzle = stamp(g, px, py, burst.angle);
      muzzle([[-9,0],[2,-11*alpha],[48*alpha,0],[2,11*alpha]], skill === 'needle' ? '#d2c4ff' : '#b9f5ff', undefined, alpha);
    } else {
      const size = (skill === 'ember' ? 33 : 23) * alpha;
      star(g, px, py, size, burst.angle, color, alpha * .75, 5);
      line(g, px, py, px + c * size * 1.1, py + s * size * 1.1, '#fff3d4', 5 * alpha, alpha);
    }
  } else if (kind === 'armor' || kind === 'split') {
    for (const side of [-1, 1]) {
      const offset = (14 + age * 88) * side * burst.size;
      const fragment = stamp(g, x + offset, y - age * 22, side * age * 5);
      fragment([[-8,-8],[8,-4],[10,6],[-2,9],[-9,3]], kind === 'armor' ? '#b6dfe4' : '#caa4bf', undefined, alpha);
    }
  } else if (kind === 'death' || kind === 'wall') {
    if (burst.from) line(g, burst.from.x, burst.from.y, x, y, color, 4, alpha * .7);
    for (let n = 0; n < (kind === 'wall' ? 8 : 5); n++) {
      const length = 13 + age * (46 + n * 13);
      const a = n * 2.381 + x;
      const c = Math.cos(a);
      const s = Math.sin(a);
      line(g, x + c * length, y + s * length, x + c * (length + 9 * alpha),
        y + s * (length + 9 * alpha), burst.color ?? color, 2.5, alpha);
    }
  }
}
