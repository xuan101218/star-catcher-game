import { GAME_SECONDS, WIDTH, HEIGHT, initialState, collect, hit, clamp, overlaps } from './logic.mjs';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const ui = Object.fromEntries(['score', 'time', 'lives', 'best', 'pause', 'sound', 'overlay', 'overlay-symbol', 'overlay-kicker', 'overlay-title', 'overlay-description', 'action', 'combo'].map(id => [id, document.getElementById(id)]));
const backdrop = Array.from({ length: 90 }, (_, i) => ({ x: (i * 193.61) % WIDTH, y: (i * 137.49) % HEIGHT, r: .5 + (i % 4) * .35, phase: i * .47 }));
let state = initialState();
let best = 0;
try { best = Number(localStorage.getItem('star-catcher-best')) || 0; } catch { /* Storage may be unavailable. */ }
let player = { x: WIDTH / 2, y: HEIGHT - 62, radius: 25 };
let objects = [];
let particles = [];
let keys = new Set();
let target = null;
let elapsed = 0;
let spawnStar = 0;
let spawnRock = 0;
let lastFrame = 0;
let comboTimeout = 0;
let soundOn = false;
let audio;

function updateUi() {
  ui.score.textContent = String(state.score).padStart(3, '0');
  ui.time.innerHTML = `${Math.ceil(state.time)}<span class="unit">s</span>`;
  ui.lives.textContent = Array.from({ length: 3 }, (_, i) => i < state.lives ? '♥' : '♡').join(' ');
  ui.lives.setAttribute('aria-label', `${state.lives} 条生命`);
  ui.best.textContent = String(best).padStart(3, '0');
  ui.pause.disabled = !state.running;
  ui.pause.textContent = state.paused ? '▶' : 'Ⅱ';
  ui.pause.setAttribute('aria-label', state.paused ? '继续游戏' : '暂停游戏');
}

function playTone(frequency, duration, type = 'sine') {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, audio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * .65), audio.currentTime + duration);
    gain.gain.setValueAtTime(.07, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration);
  } catch { /* Audio is optional. */ }
}

function showOverlay(symbol, kicker, title, description, button) {
  ui['overlay-symbol'].textContent = symbol;
  ui['overlay-kicker'].textContent = kicker;
  ui['overlay-title'].innerHTML = title;
  ui['overlay-description'].innerHTML = description;
  ui.action.innerHTML = `${button} <span>↗</span>`;
  ui.overlay.hidden = false;
}

function start() {
  state = { ...initialState(), running: true };
  player.x = WIDTH / 2;
  objects = [];
  particles = [];
  elapsed = spawnStar = spawnRock = 0;
  target = null;
  keys.clear();
  ui.combo.classList.remove('show');
  ui.overlay.hidden = true;
  updateUi();
}

function finish() {
  state.running = false;
  if (state.score > best) {
    best = state.score;
    try { localStorage.setItem('star-catcher-best', String(best)); } catch { /* Storage may be unavailable. */ }
  }
  updateUi();
  showOverlay(state.lives ? '✦' : '♡', state.lives ? '任务完成 · 太棒啦' : '飞船需要休息一下', state.lives ? '你收集了<br>一片星空！' : '再来一趟<br>星际之旅吧', `本次获得 <b>${state.score}</b> 分 · 最佳纪录 <b>${best}</b> 分`, '再玩一次');
}

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  if (state.paused) showOverlay('Ⅱ', '休息一下', '旅程暂停中', '星星们会在这里等你回来。', '继续游戏');
  else ui.overlay.hidden = true;
  updateUi();
}

function burst(x, y, color, count = 11) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const speed = 80 + Math.random() * 125;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .55, color });
  }
}

function spawn(type) {
  const radius = type === 'star' ? 15 : 20;
  objects.push({ type, x: 35 + Math.random() * (WIDTH - 70), y: -30, radius, speed: (type === 'star' ? 165 : 205) + elapsed * 1.55 + Math.random() * 55, angle: Math.random() * 6, rotation: (Math.random() - .5) * 3 });
}

function update(dt, clockDelta) {
  if (!state.running || state.paused) return;
  elapsed += clockDelta;
  state.time = Math.max(0, GAME_SECONDS - elapsed);
  if (state.time <= 0) { finish(); return; }
  if (keys.has('ArrowLeft') || keys.has('a')) { player.x -= dt * 430; target = null; }
  if (keys.has('ArrowRight') || keys.has('d')) { player.x += dt * 430; target = null; }
  if (target !== null) player.x += (target - player.x) * Math.min(1, dt * 13);
  player.x = clamp(player.x, 30, WIDTH - 30);
  spawnStar += dt;
  spawnRock += dt;
  if (spawnStar >= .57) { spawnStar -= .57; spawn('star'); }
  const rockInterval = Math.max(.72, 1.45 - elapsed * .008);
  if (spawnRock >= rockInterval) { spawnRock -= rockInterval; spawn('rock'); }
  for (let i = objects.length - 1; i >= 0; i--) {
    const item = objects[i];
    item.y += item.speed * dt;
    item.angle += item.rotation * dt;
    if (overlaps(item, player)) {
      objects.splice(i, 1);
      if (item.type === 'star') {
        state = collect(state);
        burst(item.x, item.y, '#ffce78');
        playTone(550 + Math.min(state.combo, 12) * 45, .13);
        if (state.combo >= 3) {
          ui.combo.textContent = state.combo % 5 === 0 ? `${state.combo} 连击！+25 奖励` : `${state.combo} 连击 ✦`;
          ui.combo.classList.add('show');
          comboTimeout = elapsed + 1.15;
        }
      } else {
        state = hit(state);
        burst(item.x, item.y, '#da99aa', 16);
        playTone(190, .26, 'triangle');
        if (!state.lives) { finish(); return; }
      }
    } else if (item.y > (item.type === 'star' ? player.y + player.radius + item.radius : HEIGHT + 35)) {
      objects.splice(i, 1);
      if (item.type === 'star') state.combo = 0;
    }
  }
  if (elapsed > comboTimeout) ui.combo.classList.remove('show');
  updateUi();
}

function starPath(x, y, outer, inner, tips = 5) {
  ctx.beginPath();
  for (let i = 0; i < tips * 2; i++) {
    const a = i * Math.PI / tips - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function render(t) {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, '#111b44');
  gradient.addColorStop(1, '#172b55');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#365384';
  for (const s of backdrop) {
    ctx.globalAlpha = .45 + .35 * Math.sin(t * .0016 + s.phase);
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#253c67';
  ctx.beginPath();ctx.arc(100, 560, 150, Math.PI, 0);ctx.arc(480, 600, 200, Math.PI, 0);ctx.arc(875, 565, 170, Math.PI, 0);ctx.fill();
  ctx.fillStyle = '#1b315b';
  ctx.beginPath();ctx.arc(240, 600, 110, Math.PI, 0);ctx.arc(650, 590, 125, Math.PI, 0);ctx.fill();
  for (const o of objects) {
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle);
    if (o.type === 'star') {
      ctx.shadowBlur = 23;ctx.shadowColor = '#ffd882';ctx.fillStyle = '#ffcf78';starPath(0, 0, 17, 8);ctx.fill();
      ctx.shadowBlur = 0;ctx.fillStyle = '#fff6d9';starPath(-2, -3, 6, 3);ctx.fill();
    } else {
      ctx.shadowBlur = 14;ctx.shadowColor = '#a46fbd';ctx.fillStyle = '#806eaa';
      ctx.beginPath();for (let i = 0; i < 8; i++) {const a = i * Math.PI / 4;const r = i % 2 ? 17 : 21;if (i === 0) ctx.moveTo(Math.cos(a)*r, Math.sin(a)*r);else ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);}ctx.closePath();ctx.fill();
      ctx.shadowBlur = 0;ctx.fillStyle = '#b5a3d0';ctx.beginPath();ctx.arc(-5,-6,4,0,7);ctx.arc(7,3,3,0,7);ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();ctx.translate(player.x, player.y);
  ctx.fillStyle = '#ffb583';ctx.globalAlpha = .55 + Math.sin(t * .023) * .22;ctx.beginPath();ctx.moveTo(-10,16);ctx.lineTo(0,39);ctx.lineTo(10,16);ctx.fill();ctx.globalAlpha = 1;
  ctx.shadowBlur = 22;ctx.shadowColor = '#7dcdf4';ctx.fillStyle = '#a7e7fc';ctx.beginPath();ctx.moveTo(0,-30);ctx.quadraticCurveTo(14,-6,27,13);ctx.quadraticCurveTo(8,22,0,15);ctx.quadraticCurveTo(-8,22,-27,13);ctx.quadraticCurveTo(-14,-6,0,-30);ctx.fill();
  ctx.shadowBlur = 0;ctx.fillStyle = '#4e93c8';ctx.beginPath();ctx.ellipse(0,-6,9,12,0,0,7);ctx.fill();ctx.fillStyle = '#d2f5ff';ctx.beginPath();ctx.ellipse(-3,-10,3,5,-.4,0,7);ctx.fill();ctx.restore();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];ctx.globalAlpha = Math.max(0,p.life/.55);ctx.fillStyle = p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.2,0,7);ctx.fill();ctx.globalAlpha = 1;
  }
}

function frame(t) {
  const clockDelta = Math.max(0, (t - (lastFrame || t)) / 1000);
  const dt = Math.min(clockDelta, .05);
  lastFrame = t;
  update(dt, clockDelta);
  if (state.running && !state.paused) for (const p of particles) {p.x += p.vx * dt;p.y += p.vy * dt;p.life -= dt;}
  particles = particles.filter(p => p.life > 0);
  render(t);
  requestAnimationFrame(frame);
}

function pointerPosition(event) {
  const box = canvas.getBoundingClientRect();
  target = clamp((event.clientX - box.left) * WIDTH / box.width, 30, WIDTH - 30);
}
canvas.addEventListener('pointerdown', event => { if (!state.running || state.paused) return; canvas.setPointerCapture(event.pointerId); pointerPosition(event); });
canvas.addEventListener('pointermove', event => { if (state.running && !state.paused && (event.buttons || event.pointerType === 'touch')) pointerPosition(event); });
canvas.addEventListener('pointerup', () => { target = null; });
window.addEventListener('keydown', event => {
  if (event.target instanceof Element) {
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === ' ' && event.target.closest('button, a')) return;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (['ArrowLeft', 'ArrowRight', ' ', 'a', 'd'].includes(key)) event.preventDefault();
  if (key === ' ' && !event.repeat) { if (state.running) togglePause(); else start(); }
  keys.add(key);
});
window.addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
window.addEventListener('blur', () => { keys.clear(); if (state.running && !state.paused) togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.running && !state.paused) togglePause(); });
ui.action.addEventListener('click', () => state.running && state.paused ? togglePause() : start());
ui.pause.addEventListener('click', togglePause);
ui.sound.addEventListener('click', () => { soundOn = !soundOn; ui.sound.textContent = soundOn ? '♫ 音效开启' : '♪ 音效关闭'; ui.sound.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效'); if (soundOn) playTone(660, .1); });
updateUi();
requestAnimationFrame(frame);
