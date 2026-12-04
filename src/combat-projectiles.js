import { SCOUT } from './config.js';
import { TAU, arc, line, stamp } from './combat-drawing.js';

const ice = '#8deaff';
const rifleColors = {
  kinetic: ['#f6b95f', '#fff0b9'],
  shock: ['#6bcfff', '#d7f8ff'],
  ice: ['#93dbff', '#eefaff'],
  fire: ['#ff763a', '#fff0af'],
};

function shell(g, x, y, angle, scale, color) {
  const part = stamp(g, x, y, angle, scale);
  part([[-24,-12],[-14,-7],[-9,-6],[-9,6],[-14,7],[-24,12],[-21,0]], '#414741', '#121b22');
  part([[-17,-7],[-8,-11],[7,-11],[17,-6],[22,0],[17,6],[7,11],[-8,11],[-17,7]], '#263036', '#0b1318');
  part([[-15,-6],[-7,-9],[7,-9],[17,-5],[19,-1],[-10,-2]], '#8c9792');
  part([[4,-10],[10,-9],[12,8],[5,10]], color);
  part([[13,-5],[19,-3],[22,0],[18,4],[13,6]], '#ffc16d');
  part([[-10,-5],[-4,-5],[-4,-2],[-10,-2]], '#e1dfbf');
}

export function drawProjectile(g, p) {
  const { skill } = p.shot;
  const size = skill.size ?? 1;
  const { x, y, vx, vy } = p;
  const angle = Math.atan2(vy, vx);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const part = stamp(g, x, y, angle, size);
  if (skill.id === 'ember') {
    for (let n = 4; n >= 0; n--) {
      const d = (23 + n * 9) * size;
      const sway = Math.sin(p.age * 24 - n * 1.1) * n * 1.5 * size;
      g.circle(x - c * d - s * sway, y - s * d + c * sway, (3 + n * 1.7) * size)
        .fill({ color: '#b68560', alpha: .34 - n * .049 });
    }
    part([[-20,-5],[-36,-3],[-50,0],[-35,4],[-20,5]], '#ff9b4b', undefined, .82);
    shell(g, x, y, angle, size, '#f79a4a');
    return;
  }
  if (skill.id === 'rime') {
    for (let n = 0; n < 5; n++) {
      const d = (18 + n * 11) * size;
      const offset = Math.sin(p.age * 21 - n * 1.5) * (4 + n * 2) * size;
      stamp(g, x - c * d - s * offset, y - s * d + c * offset, angle, size)
        ([[7,0],[0,-4],[-7,0],[0,4]], ice, undefined, .66 - n * .11);
    }
    part([[-20,0],[-11,-9],[6,-12],[25,0],[6,12],[-11,9]], '#5cc7df', '#213c51');
    part([[-11,-9],[6,-12],[25,0],[3,-2]], '#e5fcff');
    part([[-20,0],[3,-2],[25,0],[6,12]], '#a5eafa');
    return;
  }
  if (skill.id === 'crawler') {
    const tread = (p.age * skill.speed * .19) % 7;
    for (const side of [-1, 1]) {
      const v = side * 23;
      part([[-68,v-4],[-25,v-4],[-25,v+4],[-68,v+4]], '#27231f', undefined, .55);
      part([[-26,v-9],[16,v-9],[23,v-5],[23,v+5],[16,v+9],[-26,v+9],[-32,v+5],[-32,v-5]], '#171c1c', '#111817');
      for (let n = 0; n < 7; n++) {
        const d = -27 + n * 7 + tread;
        part([[d,v-6],[d+2.5,v-6],[d+2.5,v+6],[d,v+6]], '#8e8270');
      }
      part([[-37,v],[-58,v-8],[-67,v-1],[-52,v+7]], '#b98f65', undefined, .25);
    }
    part([[-26,-15],[14,-17],[23,-10],[23,10],[14,17],[-26,15]], '#747b60', '#252b26');
    part([[-16,-7],[0,-11],[10,-5],[10,5],[0,11],[-16,7]], '#aaa890', '#4e574b');
    part([[20,-21],[34,-25],[29,0],[34,25],[20,21]], '#c3a576', '#42382e');
    part([[21,-15],[30,-19],[27,-12],[21,-8]], '#fff0b1');
    part([[21,15],[30,19],[27,12],[21,8]], '#fff0b1');
    return;
  }
  if (skill.id === 'shear' || skill.id === 'vortex') {
    const spin = p.age * 28;
    for (let n = 0; n < 3; n++) {
      const a = spin + n * TAU / 3;
      const blade = stamp(g, x, y, a, size);
      blade([[5,4],[16,-4],[29,-2],[27,7],[20,14],[7,11]], '#79bea5', '#254a43');
      blade([[16,-4],[29,-2],[27,7],[20,11],[26,0]], '#e6ffeb');
      arc(g, x, y, 34 * size, a - .90, a + .66, '#aff9d3', 3 * size, .68);
    }
    g.circle(x, y, 8 * size).fill('#293d3a').stroke({ color: '#c7efd2', width: 2 * size });
    part([[-27,-14],[-53,-20],[-37,-10]], '#b5f6cf', undefined, .53);
    part([[-27,14],[-56,22],[-38,9]], '#b5f6cf', undefined, .48);
    return;
  }
  if (skill.id === 'needle') {
    for (const side of [-1, 1]) {
      const v = side * (7 + Math.sin(34 * p.age) * 2);
      part([[-91,v*1.8],[-28,v*1.4],[13,v],[-29,v*.68]], '#a996ff', undefined, .48);
    }
    part([[-26,-5],[19,-5],[33,0],[19,5],[-26,5],[-20,0]], '#8289b0', '#262c4c');
    part([[-18,-3],[20,-3],[33,0],[-19,1]], '#f2e8ff');
    return;
  }
  if (skill.id === 'drone') {
    const fan = (p.index - (p.salvo - 1) * .5) * 18;
    const offset = fan * Math.max(0, 1 - p.age * 2.9);
    const dart = stamp(g, x - s * offset, y + c * offset, angle, size);
    dart([[-25,0],[-7,-3],[8,0],[-7,3]], '#fbf4b9');
    dart([[-39,0],[-5,-2],[-5,2]], '#91f4e0', undefined, .61);
    if (p.age < .42) {
      const retreat = 1 - Math.min(1, p.age / .42);
      const separation = fan * (.68 + p.age * 3.5);
      const d = Math.hypot(x - SCOUT.x, y - SCOUT.y + 24);
      const behind = d * Math.min(.88, p.age * 2.2) + 36;
      const u = x - c * behind - s * separation;
      const v = y - s * behind + c * separation - 9;
      drawDrone(g, u, v, angle + fan * p.age * .032, p.age, Math.min(1, retreat * 4), size);
    }
    return;
  }
  if (skill.id === 'rifle') {
    const [trail, tip] = rifleColors[skill.element] ?? rifleColors.kinetic;
    const tail = p.shot.secondary ? -25 : -45;
    part([[tail,0],[-5,-2],[13,0],[-5,2]], trail, undefined, .75);
    part([[-9,-3],[7,-3],[14,0],[7,3],[-9,3]], tip);
  }
}

function drawDrone(g, x, y, angle, age, alpha, size) {
  const part = stamp(g, x, y, angle, size);
  part([[-14,0],[-9,-6],[0,-6],[8,-3],[15,0],[8,3],[0,6],[-9,6]], '#656f6a', '#142425', alpha);
  for (const side of [-1, 1]) {
    const w = side * (11 + 4 * Math.sin(age * 57));
    part([[-4,side*3],[-10,w],[4,w+side*4],[9,side*7],[5,side*4]], '#9ead9c', '#213334', alpha);
    part([[-18,w],[-9,w-3],[-5,w],[-9,w+3]], '#70d9cb', undefined, alpha);
  }
  part([[3,-3],[9,-2],[10,0],[9,2],[3,3]], '#caffed', undefined, alpha);
}

export function drawDrop(g, zone) {
  const { x, y, life } = zone;
  const t = Math.max(0, 1 - life / zone.shot.skill.duration);
  const remaining = 1 - t ** 1.35;
  const sx = -155 * remaining;
  const sy = -293 * remaining;
  const radius = 24 - 10 * t;
  for (const direction of [-1, 1]) {
    line(g, x + radius * direction, y - 7, x + radius * direction, y + 7, '#ffd17a', 2, .75);
    line(g, x - 7, y + radius * direction, x + 7, y + radius * direction, '#ffd17a', 2, .75);
  }
  for (let n = 4; n >= 0; n--) {
    const d = 28 + n * 10;
    g.circle(x + sx - d * .47, y + sy - d * .88, 5 + n * 2).fill({ color: '#bba48d', alpha: .31 - n * .047 });
  }
  line(g, x + sx - 13, y + sy - 26, x + sx - 30, y + sy - 57, '#ffb955', 5, .85);
  shell(g, x + sx, y + sy, 1.08, 1.35 * (zone.shot.skill.size ?? 1), '#ffad58');
}
