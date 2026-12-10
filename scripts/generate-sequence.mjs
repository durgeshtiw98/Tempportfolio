import { mkdir, writeFile } from 'node:fs/promises';

// Original vector frames for a local, scroll-scrubbed render study.
const output = new URL('../dist/assets/sequence/', import.meta.url);
await mkdir(output, { recursive: true });
const count = 48;
const along = 72;
const around = 8;
const tau = Math.PI * 2;
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, s) => a.map(v => v * s);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => mul(a, 1 / Math.hypot(...a));
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
function path(u) {
  const r = 1.55 + .42 * Math.cos(3 * u);
  return [r * Math.cos(2 * u), r * Math.sin(2 * u), .65 * Math.sin(3 * u)];
}
function tube(u, v) {
  const center = path(u);
  const tangent = unit(sub(path(u + .001), center));
  const normal = unit(cross(tangent, [0, 0, 1]));
  const binormal = unit(cross(tangent, normal));
  return add(center, add(mul(normal, .28 * Math.cos(v)), mul(binormal, .28 * Math.sin(v))));
}
function rotate([x, y, z], angle) {
  const a = angle + .3;
  const rx = x * Math.cos(a) + z * Math.sin(a);
  const rz = -x * Math.sin(a) + z * Math.cos(a);
  const b = -.65;
  return [rx, y * Math.cos(b) - rz * Math.sin(b), y * Math.sin(b) + rz * Math.cos(b)];
}
function project([x, y, z]) {
  const scale = 92 * 6 / (6 - z);
  return [360 + x * scale, 230 + y * scale];
}
const light = unit([-.4, -.8, 1]);
for (let frame = 0; frame < count; frame++) {
  const angle = frame / (count - 1) * Math.PI * .85;
  const faces = [];
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < around; j++) {
      const points = [[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([u,v]) => rotate(tube(u / along * tau, v / around * tau), angle));
      const normal = unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
      const luminance = 22 + (dot(normal, light) + 1) * 25;
      const hue = 25 + 4 * Math.sin(i / along * tau);
      const color = `hsl(${hue.toFixed(0)} 96% ${luminance.toFixed(0)}%)`;
      const coordinates = points.map(project).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
      faces.push({ z: points.reduce((n,p) => n+p[2],0)/4, svg: `<polygon points="${coordinates}" fill="${color}" stroke="${color}" stroke-width=".65"/>` });
    }
  }
  faces.sort((a,b) => a.z-b.z);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="460" viewBox="0 0 720 460"><defs><radialGradient id="halo"><stop stop-color="#f97316" stop-opacity=".2"/><stop offset="1" stop-color="#f97316" stop-opacity="0"/></radialGradient></defs><ellipse cx="360" cy="245" rx="325" ry="210" fill="url(#halo)"/>${faces.map(f=>f.svg).join('')}</svg>`;
  await writeFile(new URL(`frame-${String(frame).padStart(3,'0')}.svg`, output), svg);
}
console.log(`Generated ${count} original 720×460 SVG frames.`);
