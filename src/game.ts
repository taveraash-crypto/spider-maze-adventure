export type Difficulty = 'Hard';
export type Point = { x: number; y: number };
type Enemy = Point & {
  from: Point; kind: number; last: number;
  jumpRemaining: number; jumpCooldown: number; jumpTo: Point | null;
  stunned: number;
};
type Orb = Point & { visible: boolean; timer: number };
const enemyJumpDuration = 340;
type Spark = Point & { vx: number; vy: number; life: number; max: number; color: string; text?: string };
type Flair = { sparks: Spark[]; streak: number; message: string; messageTime: number };
const flairByGame = new WeakMap<Game, Flair>();
const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function flair(g: Game): Flair {
  let f = flairByGame.get(g);
  if (!f) { f = { sparks: [], streak: 0, message: '', messageTime: 0 }; flairByGame.set(g, f); }
  return f;
}
function celebrate(g: Game, p: Point, color: string, text = '', count = 12) {
  const f = flair(g);
  if (!reducedMotion) for (let i = 0; i < count; i++) {
    const angle = Math.PI * 2 * i / count, speed = .001 + Math.random() * .003;
    f.sparks.push({ ...p, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - .001, life: 650, max: 650, color });
  }
  if (text) f.sparks.push({ ...p, vx: 0, vy: reducedMotion ? 0 : -.0015, life: 900, max: 900, color, text });
  if (f.sparks.length > 180) f.sparks.splice(0, f.sparks.length - 180);
}
function announce(g: Game, message: string) {
  const f = flair(g); f.message = message; f.messageTime = 1900;
}
export type Game = {
  grid: number[][]; size: number; player: Point; from: Point; dir: Point; wanted: Point;
  enemies: Enemy[]; items: Map<string, string>; exit: Point; score: number; lives: number;
  level: number; time: number; elapsed: number; lastMove: number; shield: number; speed: number;
  power: number; invincible: number; difficulty: Difficulty; status: 'ready' | 'playing' | 'paused' | 'complete' | 'over' | 'victory';
  jumpRemaining: number; jumpCooldown: number; jumpFrom: Point; jumpTo: Point;
  orbs: Orb[];
  webs: Map<string, number>; webCooldown: number;
};
export const names = ['The Hollow', 'Ant Territory', 'Twisted Roots', 'Crystal Cavern', 'Silk & Shadows', 'The Deepwood', 'Scorpion Den', 'Forgotten Tunnels', 'Nightfall Passage', 'The Spider Throne'];
export const key = (p: Point) => `${p.x},${p.y}`;
export const settings = { Hard: { lives: 3, time: 125, enemy: 330, size: 25 } };
export const enemyCount = (_level: number) => 6;
export const orbGoal = 5;
let audio: AudioContext | undefined;
export function sound(type: number, enabled: boolean) {
  if (!enabled) return;
  try {
    audio ||= new AudioContext(); void audio.resume();
    const o = audio.createOscillator(), gain = audio.createGain();
    o.connect(gain); gain.connect(audio.destination); o.type = type === 2 ? 'sawtooth' : 'sine';
    o.frequency.setValueAtTime([660, 880, 160, 1040][type] || 440, audio.currentTime);
    o.frequency.exponentialRampToValueAtTime(type === 2 ? 50 : 1300, audio.currentTime + .12);
    gain.gain.setValueAtTime(.035, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .16);
    o.start(); o.stop(audio.currentTime + .17);
  } catch { /* Web Audio is optional. */ }
}
export function createGame(level: number, difficulty: Difficulty, score = 0, lives?: number): Game {
  const cfg = settings[difficulty], size = cfg.size + (level >= 6 ? 2 : 0);
  let seed = level * 3947 + size * 17;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const grid = Array.from({ length: size }, () => Array(size).fill(1));
  const stack = [{ x: 1, y: 1 }]; grid[1][1] = 0;
  while (stack.length) {
    const p = stack[stack.length - 1];
    const next = [{ x: 2, y: 0 }, { x: -2, y: 0 }, { x: 0, y: 2 }, { x: 0, y: -2 }]
      .map(d => ({ x: p.x + d.x, y: p.y + d.y }))
      .filter(n => n.x > 0 && n.y > 0 && n.x < size - 1 && n.y < size - 1 && grid[n.y][n.x]);
    if (!next.length) { stack.pop(); continue; }
    const n = next[Math.floor(random() * next.length)];
    grid[(n.y + p.y) / 2][(n.x + p.x) / 2] = 0; grid[n.y][n.x] = 0; stack.push(n);
  }
  for (let i = 0; i < size; i++) {
    const x = 1 + Math.floor(random() * (size - 2)), y = 1 + Math.floor(random() * (size - 2));
    if ((!grid[y][x - 1] && !grid[y][x + 1]) || (!grid[y - 1][x] && !grid[y + 1][x])) grid[y][x] = 0;
  }
  const items = new Map<string, string>(), floors: Point[] = [];
  grid.forEach((row, y) => row.forEach((v, x) => { if (!v && (x !== 1 || y !== 1)) floors.push({ x, y }); }));
  const exit = { x: size - 2, y: size - 2 }; items.delete(key(exit));
  ['gold', ...(level >= 5 ? ['shield', 'speed', 'power'] : [])].forEach((type, i) => {
    const p = floors[Math.floor(floors.length * (i + 1) / 5)]; if (p) items.set(key(p), type);
  });
  const orbFloors = floors.filter(p => !items.has(key(p)) && key(p) !== key(exit));
  const orbs = Array.from({ length: orbGoal }, (_, i) => ({
    ...orbFloors[Math.floor(orbFloors.length * (i + .5) / orbGoal)],
    visible: true, timer: 11000 + i * 800,
  }));
  const spawnPoints = floors.filter(p => p.x + p.y >= 12);
  const enemies = Array.from({ length: enemyCount(level) }, (_, i) => {
    const p = spawnPoints[Math.floor(spawnPoints.length * (i + .5) / enemyCount(level))];
    return {
      ...p, from: { ...p }, kind: level >= 6 ? i % 3 : i % 2, last: 0,
      jumpRemaining: 0, jumpCooldown: 1200 + i * 270, jumpTo: null, stunned: 0,
    };
  });
  return { webs: new Map(), webCooldown: 0, grid, size, player: { x: 1, y: 1 }, from: { x: 1, y: 1 }, dir: { x: 0, y: 0 }, wanted: { x: 0, y: 0 }, enemies, items, orbs, exit, score, lives: lives ?? cfg.lives, level, time: cfg.time + 20 - level * 5, elapsed: 0, lastMove: 0, shield: 0, speed: 0, power: 0, invincible: 0, difficulty, status: 'ready', jumpRemaining: 0, jumpCooldown: 0, jumpFrom: { x: 1, y: 1 }, jumpTo: { x: 1, y: 1 } };
}
export const orbCount = (g: Game) => g.orbs.length;
const walkable = (g: Game, p: Point) => g.grid[p.y]?.[p.x] === 0;
export function plantWeb(g: Game, enabled: boolean) {
  if (g.status !== 'playing' || g.webCooldown > 0 || g.webs.size >= 3) return;
  const p = g.jumpRemaining ? g.jumpTo : g.player;
  if (!walkable(g, p) || g.webs.has(key(p))) return;
  g.webs.set(key(p), g.elapsed + 15000); g.webCooldown = 3000;
  celebrate(g, p, '#c4e9ff', 'Web set!', 8); sound(1, enabled);
}
export function jumpGame(g: Game, enabled: boolean) {
  if (g.status !== 'playing' || g.jumpRemaining > 0) return;
  const d = g.wanted.x || g.wanted.y ? g.wanted : g.dir;
  if (!d.x && !d.y) return;
  const target = { x: g.player.x + d.x * 2, y: g.player.y + d.y * 2 };
  if (!walkable(g, target)) return;
  g.jumpFrom = { ...g.player }; g.jumpTo = target; g.dir = { ...d };
  celebrate(g, g.player, '#b9e88e', '', 7);
  g.jumpRemaining = 420; sound(1, enabled);
}
const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
function relocateOrb(g: Game, orb: Orb) {
  const queue = [{ ...g.player, distance: 0 }], seen = new Set([key(g.player)]);
  const candidates: Point[] = [];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (p.distance >= 5 && !g.items.has(key(p)) && key(p) !== key(g.exit)
      && !g.orbs.some(o => key(o) === key(p))
      && !g.enemies.some(e => key(e) === key(p))) candidates.push(p);
    if (p.distance >= 18) continue;
    for (const d of directions) {
      const n = { x: p.x + d.x, y: p.y + d.y, distance: p.distance + 1 };
      if (walkable(g, n) && !seen.has(key(n))) { seen.add(key(n)); queue.push(n); }
    }
  }
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  if (target) { orb.x = target.x; orb.y = target.y; }
  orb.visible = true; orb.timer = 10000 - g.level * 200;
  celebrate(g, orb, '#9cecf6', '', 9);
}
function chase(g: Game, start: Point): Point | undefined {
  const queue = [{ ...g.player }], distances = new Map<string, number>([[key(g.player), 0]]);
  for (let i = 0; i < queue.length; i++) for (const d of directions) {
    const p = queue[i], n = { x: p.x + d.x, y: p.y + d.y };
    if (walkable(g, n) && !distances.has(key(n))) { distances.set(key(n), distances.get(key(p))! + 1); queue.push(n); }
  }
  return directions.map(d => ({ x: start.x + d.x, y: start.y + d.y })).filter(p => walkable(g, p)).sort((a, b) => (distances.get(key(a)) ?? 999) - (distances.get(key(b)) ?? 999))[0];
}
export function updateGame(g: Game, dt: number, enabled: boolean) {
  const f = flair(g);
  if (g.status !== 'paused') {
    f.messageTime = Math.max(0, f.messageTime - dt);
    f.sparks = f.sparks.filter(p => p.life > dt);
    for (const p of f.sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.text) p.vy += dt * .000004; }
  }
  if (g.status !== 'playing') return;
  g.elapsed += dt; g.time = Math.max(0, g.time - dt / 1000);
  for (const orb of g.orbs) {
    orb.timer -= dt;
    if (orb.timer <= 0) {
      if (orb.visible) {
        celebrate(g, orb, '#9cecf6', '', 6); orb.visible = false; orb.timer = 1300;
      } else relocateOrb(g, orb);
    }
  }
  for (const effect of ['shield', 'speed', 'power', 'invincible', 'jumpCooldown', 'webCooldown'] as const) g[effect] = Math.max(0, g[effect] - dt);
  for (const [k, expires] of g.webs) if (expires <= g.elapsed) g.webs.delete(k);
  let landed = false;
  if (g.jumpRemaining > 0) {
    g.jumpRemaining = Math.max(0, g.jumpRemaining - dt);
    if (!g.jumpRemaining) {
      g.player = { ...g.jumpTo }; g.from = { ...g.player }; g.lastMove = g.elapsed; landed = true;
      celebrate(g, g.player, '#b9e88e', '', 8);
    }
  }
  const hurt = () => {
    celebrate(g, g.player, '#ffab93', 'Ouch!', 22); f.streak = 0;
    announce(g, 'Shake it off, little spider!');
    g.lives--; sound(2, enabled); g.invincible = 2500; g.jumpRemaining = 0;
    g.player = { x: 1, y: 1 }; g.from = { ...g.player }; g.dir = { x: 0, y: 0 }; g.wanted = { x: 0, y: 0 };
    if (g.lives <= 0) g.status = 'over';
  };
  if (!g.time) { hurt(); g.time = settings[g.difficulty].time; }
  if (g.status !== 'playing') return;
  if (landed || (!g.jumpRemaining && g.elapsed - g.lastMove >= (g.speed ? 76 : 135))) {
    g.lastMove = g.elapsed; g.from = { ...g.player };
    const wanted = { x: g.player.x + g.wanted.x, y: g.player.y + g.wanted.y };
    if (walkable(g, wanted)) g.dir = { ...g.wanted };
    const next = { x: g.player.x + g.dir.x, y: g.player.y + g.dir.y };
    if (!landed && walkable(g, next)) g.player = next;
    const caughtOrb = g.orbs.find(o => o.visible && key(o) === key(g.player));
    const item = caughtOrb ? 'orb' : g.items.get(key(g.player));
    if (item) {
      if (caughtOrb) g.orbs = g.orbs.filter(o => o !== caughtOrb);
      else g.items.delete(key(g.player));
      g.score += item === 'gold' ? 250 : item === 'orb' ? 10 : 50;
      celebrate(g, g.player, item === 'gold' ? '#ffda7e' : '#c5f49a', item === 'orb' ? '+10' : item === 'gold' ? '+250' : '+50', item === 'orb' ? 6 : 22);
      if (item === 'orb') {
        f.streak++;
        announce(g, `Caught! ${orbGoal - orbCount(g)} / ${orbGoal} orbs secured!`);
        if (!orbCount(g)) announce(g, 'All orbs found! Follow the glowing exit!');
      } else announce(g, item === 'gold' ? 'Golden web! What a find!' : item === 'shield' ? 'Shield up! Feeling fearless.' : item === 'speed' ? 'Eight legs. Extra speedy!' : 'Spider Power! Your turn to chase!');
      if (item === 'shield' || item === 'speed' || item === 'power') g[item] = 8000;
      sound(item === 'orb' ? 0 : 1, enabled);
    }
    if (key(g.player) === key(g.exit) && orbCount(g) === 0) {
      g.score += 500 + Math.floor(g.time) * 2; g.status = g.level === 10 ? 'victory' : 'complete';
      for (let i = 0; i < 5; i++) celebrate(g, { x: g.size * (i + 1) / 6, y: g.size * .32 }, ['#b9e88e', '#ffda7e', '#c4a3f2', '#94d9ef', '#f5a79f'][i], '', 28);
      sound(3, enabled); return;
    }
  }
  const triggeredWebs = new Set<string>();
  const trapEnemy = (e: Enemy) => {
    if (e.jumpRemaining || !g.webs.has(key(e))) return false;
    triggeredWebs.add(key(e)); e.stunned = 3000;
    e.from = { x: e.x, y: e.y }; e.last = g.elapsed;
    celebrate(g, e, '#c4e9ff', 'Stunned! 3s', 14); sound(1, enabled);
    return true;
  };
  for (const e of g.enemies) {
    if (e.stunned > 0) {
      e.stunned = Math.max(0, e.stunned - dt); e.last = g.elapsed;
      continue;
    }
    if (trapEnemy(e)) continue;
    e.jumpCooldown = Math.max(0, e.jumpCooldown - dt);
    let enemyLanded = false;
    if (e.jumpRemaining > 0) {
      e.jumpRemaining = Math.max(0, e.jumpRemaining - dt);
      if (e.jumpRemaining > 0) continue;
      if (e.jumpTo) { e.x = e.jumpTo.x; e.y = e.jumpTo.y; }
      e.from = { x: e.x, y: e.y }; e.jumpTo = null; e.last = g.elapsed;
      enemyLanded = true;
      if (trapEnemy(e)) continue;
    }
    const interval = .85 * (settings[g.difficulty].enemy + (g.level === 1 ? 250 : 0) - g.level * 9) / (1 + e.kind * .22);
    if (!enemyLanded && g.elapsed - e.last >= interval) {
      e.last = g.elapsed;
      if (!e.jumpCooldown) {
        const leaps = directions
          .map(d => ({ x: e.x + d.x * 2, y: e.y + d.y * 2 }))
          .filter(p => walkable(g, p));
        const distance = (p: Point) => Math.abs(p.x - g.player.x) + Math.abs(p.y - g.player.y);
        const hunting = !g.power;
        const candidates = hunting ? leaps.filter(p => distance(p) < distance(e)) : leaps;
        const target = hunting
          ? candidates.sort((a, b) => distance(a) - distance(b))[0]
          : candidates[Math.floor(Math.random() * candidates.length)];
        if (target) {
          e.from = { x: e.x, y: e.y }; e.jumpTo = target;
          e.jumpRemaining = enemyJumpDuration; e.jumpCooldown = 2600 - e.kind * 400;
          continue;
        }
      }
      const options = directions.map(d => ({ x: e.x + d.x, y: e.y + d.y })).filter(p => walkable(g, p));
      const forward = options.filter(p => key(p) !== key(e.from)), choices = forward.length ? forward : options;
      const n = !g.power ? chase(g, e) : choices[Math.floor(Math.random() * choices.length)];
      e.from = { x: e.x, y: e.y }; if (n) { e.x = n.x; e.y = n.y; }
    }
    if (trapEnemy(e)) continue;
    const crossed = key(e.from) === key(g.player) && key(e) === key(g.from) && g.elapsed - e.last < 140;
    if ((key(e) === key(g.player) || crossed) && !g.invincible && !g.jumpRemaining) {
      if (g.power) { g.score += 200; e.x = g.size - 2; e.y = 1; e.from = { x: e.x, y: e.y }; e.jumpTo = null; e.jumpRemaining = 0; e.jumpCooldown = 1600; sound(1, enabled); }
      else if (!g.shield) { hurt(); break; }
    }
  }
  for (const k of triggeredWebs) g.webs.delete(k);
}
export function drawGame(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  const w = 680, cell = w / g.size;
  const clock = reducedMotion ? 0 : g.status === 'playing' ? g.elapsed : g.status === 'ready' ? now : g.elapsed;
  ctx.clearRect(0, 0, w, w); ctx.fillStyle = '#0b1516'; ctx.fillRect(0, 0, w, w);
  const glow = ctx.createRadialGradient(w * .5, w * .4, 20, w * .5, w * .4, w * .7);
  glow.addColorStop(0, '#193328'); glow.addColorStop(1, '#091313');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, w);
  g.grid.forEach((row, y) => row.forEach((v, x) => {
    if (!v) return;
    ctx.fillStyle = '#182e2b'; ctx.strokeStyle = '#2c5145'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#254338'; ctx.fillRect(x * cell + 5, y * cell + 4, cell - 10, 1);
    if ((x * 17 + y * 31 + g.level) % 29 === 0) {
      const cx = (x + .5) * cell, cy = (y + .55) * cell;
      ctx.strokeStyle = '#91b999'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, cy + 5); ctx.lineTo(cx, cy - 2); ctx.stroke();
      ctx.fillStyle = (x + y) % 2 ? '#b89bdc' : '#74bdb1';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.ellipse(cx, cy - 2, 5, 3, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
  }));
  for (let i = 0; i < 15; i++) {
    const x = ((i * 137 + Math.sin(clock / 2500 + i) * 15) % 640 + 640) % 640 + 20;
    const y = (i * 97 + Math.cos(clock / 2900 + i * 2) * 14) % 640 + 20;
    ctx.fillStyle = '#a6dc9766'; ctx.shadowColor = '#b9e88e'; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  const drawWeb = (p: Point, radius: number) => {
    const cx = (p.x + .5) * cell, cy = (p.y + .5) * cell;
    ctx.strokeStyle = '#c4e9ff'; ctx.lineWidth = 1.2;
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const angle = i * Math.PI / 4, r = radius * ring / 3;
        const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
        if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius); ctx.stroke();
    }
  };
  for (const [k] of g.webs) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillStyle = '#294c5c99'; ctx.beginPath(); ctx.arc((x + .5) * cell, (y + .5) * cell, cell * .45, 0, Math.PI * 2); ctx.fill();
    drawWeb({ x, y }, cell * .43);
  }
  const collectibles: [string, string][] = [
    ...g.items,
    ...g.orbs.filter(o => o.visible).map(o => [key(o), 'orb'] as [string, string]),
  ];
  for (const [k, type] of collectibles) {
    const [x, y] = k.split(',').map(Number), cx = (x + .5) * cell, cy = (y + .5) * cell;
    const orb = type === 'orb' ? g.orbs.find(o => key(o) === k) : undefined;
    ctx.fillStyle = type === 'orb' ? (orb && orb.timer < 2000 ? '#ffcf83' : '#a6f2ff') : type === 'gold' ? '#f4cc70' : type === 'shield' ? '#91cfff' : type === 'speed' ? '#e2a1ef' : '#a2f3b4';
    const pulse = Math.sin(clock / 350 + x * .5 + y * .7);
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = type === 'orb' ? 8 + pulse * 3 : 16 + pulse * 4;
    ctx.beginPath(); ctx.arc(cx, cy, type === 'orb' ? 6 + pulse * .5 : 6 + pulse * .6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    if (orb) {
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, orb.timer / (10000 - g.level * 200))); ctx.stroke();
      ctx.fillStyle = '#effeff'; ctx.beginPath(); ctx.arc(cx - 2, cy - 2, 1.7, 0, Math.PI * 2); ctx.fill();
    }
    if (type !== 'orb') {
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, 10 + pulse, clock / 700, clock / 700 + Math.PI * 1.4); ctx.stroke();
    }
    if (type !== 'orb') { ctx.fillStyle = '#10241c'; ctx.font = `bold ${cell * .43}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(type === 'gold' ? '✧' : type === 'shield' ? '+' : type === 'speed' ? 'ϟ' : '★', cx, cy + cell * .16); }
  }
  ctx.strokeStyle = !orbCount(g) ? '#b9f487' : '#687e73'; ctx.lineWidth = 2;
  ctx.strokeRect(g.exit.x * cell + 5, g.exit.y * cell + 5, cell - 10, cell - 10);
  ctx.fillStyle = ctx.strokeStyle; ctx.font = `${cell * .55}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('↗', (g.exit.x + .5) * cell, (g.exit.y + .7) * cell);
  if (!orbCount(g)) {
    ctx.strokeStyle = '#c5f49a'; ctx.shadowColor = '#b9e88e'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc((g.exit.x + .5) * cell, (g.exit.y + .5) * cell, cell * (.5 + .1 * Math.sin(clock / 300)), 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
  }
  const bug = (p: Point, color: string, spider: boolean, moving: boolean, kind = 0) => {
    const r = cell * .24;
    ctx.save(); ctx.translate((p.x + .5) * cell, (p.y + .5) * cell); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) for (let i = 0; i < (spider ? 4 : 3); i++) {
      const offset = (i - (spider ? 1.5 : 1)) * r * .7, wiggle = moving ? Math.sin(clock / 85 + i * 2) * 2 : 0;
      ctx.beginPath(); ctx.moveTo(side * r * .5, offset); ctx.lineTo(side * r * 1.35, offset - r * .6 + wiggle); ctx.lineTo(side * r * 1.8, offset + r * .35 + wiggle); ctx.stroke();
    }
    ctx.shadowColor = color; ctx.shadowBlur = spider ? 15 : 5;
    ctx.beginPath(); ctx.ellipse(0, r * .2, r * .8, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(0, -r * .7, r * .6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c1a15'; ctx.beginPath(); ctx.arc(-r * .25, -r * .85, 1.3, 0, 7); ctx.arc(r * .25, -r * .85, 1.3, 0, 7); ctx.fill();
    if (spider) {
      ctx.fillStyle = '#f6ffe8';
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * r * .32, -r * .85, r * .25, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#142316';
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * r * .32 + g.dir.x * .6, -r * .85 + g.dir.y * .6, r * .13, 0, Math.PI * 2); ctx.fill(); }
    }
    if (kind === 2) { ctx.strokeStyle = '#d69bdb'; ctx.beginPath(); ctx.arc(r, r * .7, r * 1.1, 0, Math.PI * 1.3); ctx.stroke(); }
    ctx.restore();
  };
  for (const e of g.enemies) {
    if (e.stunned > 0) {
      bug(e, '#91b7c9', false, false, e.kind); drawWeb(e, cell * .47);
      ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
      const label = `${(e.stunned / 1000).toFixed(1)}s`, x = (e.x + .5) * cell, y = e.y * cell - 3;
      ctx.strokeStyle = '#0b1516'; ctx.strokeText(label, x, y);
      ctx.fillStyle = '#e0f6ff'; ctx.fillText(label, x, y);
      continue;
    }
    const t = Math.min(1, (g.elapsed - e.last) / 160);
    const color = g.power ? '#9c7bc2' : ['#ed7a70', '#7dc6ed', '#c598d8'][e.kind];
    if (e.jumpRemaining && e.jumpTo) {
      const flight = 1 - e.jumpRemaining / enemyJumpDuration, arc = Math.sin(flight * Math.PI);
      const p = { x: e.from.x + (e.jumpTo.x - e.from.x) * flight, y: e.from.y + (e.jumpTo.y - e.from.y) * flight };
      const cx = (p.x + .5) * cell, cy = (p.y + .5) * cell;
      ctx.fillStyle = '#00000080'; ctx.beginPath();
      ctx.ellipse(cx, cy + cell * .2, cell * .3, cell * .12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc((e.jumpTo.x + .5) * cell, (e.jumpTo.y + .5) * cell, cell * .35, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(cx, cy - arc * cell * .8);
      ctx.scale(1 + arc * .2, 1 + arc * .2); ctx.translate(-cx, -cy);
      bug(p, color, false, g.status === 'playing', e.kind); ctx.restore();
    } else {
      bug({ x: e.from.x + (e.x - e.from.x) * t, y: e.from.y + (e.y - e.from.y) * t }, color, false, g.status === 'playing', e.kind);
    }
  }
  const t = Math.min(1, (g.elapsed - g.lastMove) / (g.speed ? 76 : 135));
  const flight = 1 - g.jumpRemaining / 420;
  const p = g.jumpRemaining
    ? { x: g.jumpFrom.x + (g.jumpTo.x - g.jumpFrom.x) * flight, y: g.jumpFrom.y + (g.jumpTo.y - g.jumpFrom.y) * flight }
    : { x: g.from.x + (g.player.x - g.from.x) * t, y: g.from.y + (g.player.y - g.from.y) * t };
  if (g.shield || g.power || g.invincible) {
    ctx.strokeStyle = g.power ? '#dca0f3' : '#9cd6f8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc((p.x + .5) * cell, (p.y + .5) * cell, cell * .48, 0, Math.PI * 2); ctx.stroke();
  }
  if (g.jumpRemaining) {
    const arc = Math.sin(flight * Math.PI);
    if (!reducedMotion) {
      ctx.strokeStyle = '#b9e88e66'; ctx.lineWidth = 2; ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo((g.jumpFrom.x + .5) * cell, (g.jumpFrom.y + .5) * cell);
      ctx.quadraticCurveTo((g.jumpFrom.x + g.jumpTo.x + 1) * cell / 2, (g.jumpFrom.y + g.jumpTo.y + 1) * cell / 2 - cell * 1.5, (g.jumpTo.x + .5) * cell, (g.jumpTo.y + .5) * cell);
      ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = '#00000080'; ctx.beginPath();
    ctx.ellipse((p.x + .5) * cell, (p.y + .7) * cell, cell * .3, cell * .12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    const cx = (p.x + .5) * cell, cy = (p.y + .5) * cell;
    ctx.translate(cx, cy - arc * cell * .9); ctx.scale(1 + arc * .3, 1 + arc * .3); ctx.translate(-cx, -cy);
    bug(p, '#dcffb7', true, g.status === 'playing'); ctx.restore();
  } else bug(p, '#bbf38a', true, g.status === 'playing');
  const f = flair(g);
  ctx.save();
  for (const s of f.sparks) {
    ctx.globalAlpha = Math.min(1, s.life / 250); ctx.fillStyle = s.color;
    const x = (s.x + .5) * cell, y = (s.y + .5) * cell;
    if (s.text) {
      ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.strokeStyle = '#0b1516'; ctx.lineWidth = 4; ctx.strokeText(s.text, x, y - cell * .5); ctx.fillText(s.text, x, y - cell * .5);
    } else { ctx.beginPath(); ctx.arc(x, y, 2.3 * s.life / s.max + .5, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  if (f.messageTime && g.status === 'playing') {
    ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    const width = ctx.measureText(f.message).width + 32;
    ctx.fillStyle = '#122019f5'; ctx.strokeStyle = '#8fb96b'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect((w - width) / 2, 8, width, 36, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e1f7cc'; ctx.fillText(f.message, w / 2, 31);
  }
}
