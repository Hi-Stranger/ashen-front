export const TAU = Math.PI * 2;

export function noise(index) {
  const value = Math.sin(index * 127.1 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function line(g, x, y, ex, ey, color, width, alpha = 1) {
  g.moveTo(x, y).lineTo(ex, ey).stroke({ color, width, alpha });
}

export function arc(g, x, y, radius, start, end, color, width, alpha) {
  g.moveTo(x + Math.cos(start) * radius, y + Math.sin(start) * radius)
    .arc(x, y, radius, start, end).stroke({ color, width, alpha });
}

export function star(g, x, y, radius, rotation, color, alpha, points = 7) {
  const vertices = [];
  for (let n = 0; n < points * 2; n++) {
    const a = rotation + n * Math.PI / points;
    const r = n % 2 ? radius * .38 : radius * (.67 + noise(n + x) * .33);
    vertices.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.poly(vertices).fill({ color, alpha });
}

export function stamp(g, x, y, angle, scale = 1) {
  const c = Math.cos(angle) * scale;
  const s = Math.sin(angle) * scale;
  return (points, color, rim, alpha = 1) => {
    g.poly(points.flatMap(([u, v]) => [x + u * c - v * s, y + u * s + v * c])).fill({ color, alpha });
    if (rim) g.stroke({ color: rim, width: 1.5 * scale, alpha });
  };
}
