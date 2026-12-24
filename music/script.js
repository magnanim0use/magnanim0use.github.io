{
// Colors from the portfolio site. night must match --bg in styles.css.
const PALETTE = {
  night: '#0e131d',
  glow: '#1a2230',       // the lighter middle of the cover
  coral: '#c67962',
  gold: '#a88d60',
  slate: '#5b6a86',
  green: '#54756d',
  silver: '#c9cfda',     // lines and strings
  steel: '#5a6377',      // the dark side of the big ring
};

const $ = s => document.querySelector(s);
const TAU = Math.PI * 2, { sin, cos, min, max, hypot, abs, floor } = Math;
const stillness = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Song list and player ----------
   songs.json is the whole list. Each entry has a title, a file (an audio path,
   or "" until it is ready) and, optionally, levels: loudness ten times a second,
   one digit 0-9 each, so the cover follows the song. */
const audio = $('#player'), list = $('#songs'), find = $('#find');
let songs = [], rows = [], now = -1;

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PLAY = icon('<path fill="currentColor" d="M7 3.5 20.5 12 7 20.5Z"/>');
const PAUSE = icon('<path fill="currentColor" d="M5.5 4h4.5v16H5.5zM14 4h4.5v16H14z"/>');
const DOWNLOAD = icon('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m-5-4.5 5 5 5-5M4.5 20h15"/>');

const clock = s => isFinite(s) ? floor(s / 60) + ':' + String(floor(s % 60)).padStart(2, '0') : '';

function build() {
  rows = songs.map((song, i) => {
    const li = document.createElement('li');
    const tag = song.file ? 'button' : 'div';
    li.innerHTML = `<${tag} class="play">${PLAY}</${tag}>
      <div><p class="name"><span>${i + 1} · </span></p></div><span class="time"></span>`;
    li.querySelector('.name').append(song.title);
    const row = { li, time: li.querySelector('.time'), body: li.children[1] };
    list.append(li);
    if (!song.file) {
      row.time.textContent = 'Coming soon';
      return row;
    }
    li.className = 'ready';
    row.play = li.querySelector('button');
    row.play.setAttribute('aria-label', 'Play ' + song.title);
    const get = document.createElement('a');
    get.className = 'get';
    get.href = song.file;
    get.download = song.title + (song.file.match(/\.\w+$/)?.[0] ?? '');
    get.setAttribute('aria-label', 'Download ' + song.title);
    get.innerHTML = DOWNLOAD;
    li.append(get);
    li.onclick = e => { if (!e.target.closest('.get, .seek')) toggle(i); };
    if (song.levels) row.length = song.levels.length / 10;
    row.time.textContent = clock(row.length);
    return row;
  });
  find.hidden = songs.length < 13;
  lengths();
}

// Read each song's length from the start of its file, one at a time.
async function lengths() {
  for (const [i, row] of rows.entries()) {
    if (!row.play || row.length) continue;
    const probe = new Audio();
    probe.preload = 'metadata';
    await new Promise(done => {
      probe.onloadedmetadata = probe.onerror = done;
      setTimeout(done, 8000);
      probe.src = songs[i].file;
    });
    row.length = probe.duration;
    if (i !== now) row.time.textContent = clock(row.length);
    probe.removeAttribute('src');
  }
}

const seek = document.createElement('input');
Object.assign(seek, { type: 'range', id: 'seek', className: 'seek', min: 0, max: 1000 });
seek.oninput = () => {
  if (!audio.duration) return;
  audio.currentTime = seek.value / 1000 * audio.duration;
  tick();
};

function face() {
  const row = rows[now], on = !audio.paused;
  row.play.innerHTML = on ? PAUSE : PLAY;
  row.play.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + songs[now].title);
}

function load(i) {
  if (now >= 0) {
    const old = rows[now];
    old.li.classList.remove('on');
    old.play.innerHTML = PLAY;
    old.play.setAttribute('aria-label', 'Play ' + songs[now].title);
    old.time.textContent = clock(old.length);
  }
  now = i;
  audio.src = songs[i].file;
  rows[i].li.classList.add('on');
  seek.value = 0;
  seek.style.setProperty('--p', '0%');
  seek.setAttribute('aria-label', 'Position in ' + songs[i].title);
  rows[i].body.append(seek);
}

function toggle(i) {
  if (now === i && !audio.paused) return audio.pause();
  if (now !== i) load(i);
  audio.play().catch(e => {
    if (e.name !== 'AbortError') rows[i].time.textContent = 'Could not play';
  });
}

function tick() {
  if (now < 0 || !audio.duration) return;
  const p = audio.currentTime / audio.duration;
  seek.value = p * 1000;
  seek.style.setProperty('--p', p * 100 + '%');
  seek.setAttribute('aria-valuetext', clock(audio.currentTime));
  rows[now].length = audio.duration;
  rows[now].time.textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration);
}

audio.onplay = audio.onpause = face;
audio.ontimeupdate = audio.onloadedmetadata = tick;
audio.onended = () => {
  const next = songs.findIndex((s, i) => i > now && s.file);
  if (next > 0) toggle(next);
};

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
find.oninput = () => {
  const q = plain(find.value.trim());
  let hits = 0;
  rows.forEach((r, i) => {
    r.li.hidden = !plain(songs[i].title).includes(q);
    if (!r.li.hidden) hits++;
  });
  $('#none').hidden = hits > 0;
};

// Reads songs.json, forgiving the usual slips from editing by hand: a comma left
// after the last song, one missing between songs, or curly quotes from a paste.
function readList(text) {
  try {
    return JSON.parse(text);
  } catch (slip) {
    const mended = text
      .replace(/^\uFEFF/, '')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/}\s*{/g, '},{')
      .replace(/,(\s*[\]}])/g, '$1');
    try {
      const data = JSON.parse(mended);
      console.warn('songs.json has a typo that the page worked around:', slip.message);
      return data;
    } catch {
      throw new Error('There is a typo in songs.json: ' + slip.message);
    }
  }
}

async function loadSongs() {
  if (location.protocol === 'file:') {
    throw new Error('Browsers block the song list when a page is opened as a file. In Terminal, go to the folder that holds this page, run "python3 -m http.server", then open http://localhost:8000.');
  }
  const reply = await fetch('songs.json', { cache: 'no-cache' }).catch(() => {
    throw new Error('The server did not answer. Check that it is running, then reload.');
  });
  if (reply.status === 404) throw new Error('songs.json was not found. It belongs in the same folder as index.html.');
  if (!reply.ok) throw new Error('The server answered with error ' + reply.status + '.');
  const data = readList(await reply.text());
  if (!Array.isArray(data)) throw new Error('songs.json should be a list that starts with [ and ends with ].');
  songs = data.filter(song => song && song.title);
  build();
}

loadSongs().catch(e => {
  console.error(e);
  $('#fail').textContent = 'The songs could not be loaded. ' + e.message;
  $('#fail').hidden = false;
});

/* ---------- Cover ----------
   Positions and sizes are in units from the middle of the cover. The two groups
   sit side by side on a wide screen and stack on a tall one. */

// group, x, y, radius, color, outline width in px (0 for none)
const CIRCLES = [
  [0, -1.75,  .35, 1.95, 'gold', 0],
  [0,  -.05, -.8,  1.2,  'coral', 1.5],
  [0, -3.05, -1.0, 1.05, 'slate', 1.2],
  [0,   .1,  1.4,  1.1,  'green', 1.2],
  [0,  1.0,   .4,   .78, 'slate', 0],
  [0, -3.3,  1.35,  .72, 'green', 1.2],
  [0, -1.45,-1.75,  .5,  'coral', 0],
  [1,  3.75, -.75, 1.3,  'slate', 0],
  [1,  4.65, -.15,  .62, 'coral', 1.5],
  [1,  3.05, 1.35,  .52, 'gold', 1.2],
  [1,  5.05, 1.55,  .8,  'green', 0],
];
// the same, for the small solid ones; the last number is a heavy rim, in units
const DOTS = [
  [0, -.05, -.8,  .5,  'gold', .07],
  [0, -.05, -.8,  .14, 'night', 0],
  [0, -5.3, -1.5, .27, 'coral', .06],
  [0, -5.0,  1.9, .15, 'green', 0],
  [0, -2.3,  .95, .13, 'night', 0],
  [0, -1.0, 2.55, .2,  'slate', .03],
  [1,  3.3, -1.2, .25, 'night', 0],
  [1,  2.2, -2.35,.2,  'gold', .04],
  [1,  5.85,-2.0, .3,  'slate', 0],
  [1,  2.0,  2.5, .08, 'silver', 0],
  [1,  5.05, 1.55,.17, 'night', 0],
];
// group, x, y, radius, width in units
const RINGS = [[0, -1.2, .05, 2.95, .13], [1, 3.75, .2, 2.35, .025]];
// group, x1, y1, x2, y2, width in px
const LINES = [
  [0, -3.9, 2.6,  1.5, -2.7, 2.4], [0, -4.4, -2.1, -.4, 2.3, 1],
  [0, -5.2, .35, -4.2, -.75, 1.2], [0, -5.0, .5, -4.0, -.6, 1.2], [0, -5.3, -.4, -4.0, .15, 1],
  [1, 2.55, -1.9, 5.5, 2.5, 1.2],  [1, 6.0, -.95, 6.0, 1.0, 2.6], [1, 5.75, -.55, 6.25, -.55, 1.2], [1, 5.75, -.3, 6.25, -.3, 1.2],
  [1, 2.45, 2.3, 3.5, 1.75, 1], [1, 2.6, 2.5, 3.65, 1.95, 1],
];
const OPEN_STRINGS = [82.4, 110, 146.8, 196, 246.9, 329.6];   // a guitar's, low to high

const canvas = $('#cover'), g = canvas.getContext('2d');
let W = 0, H = 0, unit = 1, time = 0, last = 0, visible = true;
let circles = [], strings = [], place = () => [0, 0];

// Uneven pigment, so the flat circles look painted.
const blotch = document.createElement('canvas');
blotch.width = blotch.height = 48;
{
  const b = blotch.getContext('2d');
  for (let i = 0; i < 48 * 48; i++) {
    b.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '10,14,21'},${Math.random() * .055})`;
    b.fillRect(i % 48, floor(i / 48), 1, 1);
  }
}

function paint(radius, color, scale) {
  const c = document.createElement('canvas'), size = c.width = c.height = max(2, Math.ceil(radius * 2 * scale));
  const p = c.getContext('2d');
  p.fillStyle = color;
  p.beginPath();
  p.arc(size / 2, size / 2, size / 2, 0, TAU);
  p.fill();
  p.globalCompositeOperation = 'source-atop';
  p.drawImage(blotch, 0, 0, size, size);
  const light = p.createLinearGradient(0, 0, size, size);
  light.addColorStop(0, 'rgba(255,255,255,.14)');
  light.addColorStop(.7, 'rgba(255,255,255,0)');
  p.fillStyle = light;
  p.fillRect(0, 0, size, size);
  return c;
}

function resize() {
  const ratio = min(devicePixelRatio || 1, 2);
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  if (!W || !H) return;
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);

  const tall = W / H < 1;
  unit = tall ? min(W / 7.5, H / 9.3) : min(W / 13, H / 6.9);
  const shift = tall ? [[1, -1.35], [-2.75, 2.15]] : [[0, 0], [0, 0]];
  place = (group, x, y) => [W / 2 + (x + shift[group][0]) * unit, H / 2 + (y + shift[group][1]) * unit];

  circles = CIRCLES.map(([group, x, y, r, color, rim], i) => {
    const [cx, cy] = place(group, x, y);
    return { x: cx, y: cy, r: r * unit, rim, energy: circles[i]?.energy ?? 0, picture: paint(r * unit, PALETTE[color], ratio) };
  });
  strings = OPEN_STRINGS.map((pitch, i) => ({
    pitch,
    x0: -10, y0: H * (.6 + i * .038),
    x1: W + 10, y1: H * (.3 + i * .03),
    width: 2 - i * .22,
    swing: strings[i]?.swing ?? 0,
    at: strings[i]?.at ?? .5,
  }));
  draw();
}

function stroke(points, width) {
  g.beginPath();
  for (const p of points) g.lineTo(...p);
  g.lineWidth = width;
  g.stroke();
}

function disc(x, y, r) {
  g.beginPath();
  g.arc(x, y, max(r, 0), 0, TAU);
}

function band(group, points, color) {
  g.fillStyle = color;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(...place(group, x, y));
  g.fill();
}

const drift = i => [sin(time * .32 + i * 1.9) * .05 * unit, cos(time * .27 + i * 1.3) * .05 * unit];

function draw() {
  g.globalAlpha = 1;
  g.lineCap = 'round';
  g.fillStyle = PALETTE.night;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, max(W * .5, H * .6));
  glow.addColorStop(0, PALETTE.glow);
  glow.addColorStop(1, PALETTE.night);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  band(0, [[-7.5, 5.2], [-5.9, 6.2], [4.6, -5.2], [3.7, -5.4]], 'rgba(84,117,109,.22)');
  band(1, [[1.3, -5], [2.3, -5], [8.6, 4.4], [7.2, 6]], 'rgba(91,106,134,.24)');
  const fade = g.createLinearGradient(0, H * .78, 0, H);   // melt into the list below
  fade.addColorStop(0, 'rgba(14,19,29,0)');
  fade.addColorStop(1, PALETTE.night);
  g.fillStyle = fade;
  g.fillRect(0, H * .78, W, H * .22);

  circles.forEach((c, i) => {
    const [dx, dy] = drift(i), r = c.r * (1 + c.energy * .035 * sin(time * 7 + i));
    g.globalAlpha = .8;   // see-through, so overlaps mix
    g.drawImage(c.picture, c.x + dx - r, c.y + dy - r, r * 2, r * 2);
  });

  g.globalAlpha = 1;
  g.strokeStyle = PALETTE.silver;
  for (const [group, x, y, r, w] of RINGS) {
    disc(...place(group, x, y), r * unit);
    g.lineWidth = max(1, w * unit);
    if (w > .1) {   // the heavy ring catches the light, like the dial on the portfolio
      const [cx, cy] = place(group, x, y), metal = g.createLinearGradient(cx - r * unit * .7, cy - r * unit * .7, cx + r * unit * .7, cy + r * unit * .7);
      metal.addColorStop(0, PALETTE.silver);
      metal.addColorStop(1, PALETTE.steel);
      g.strokeStyle = metal;
    }
    g.stroke();
    g.strokeStyle = PALETTE.silver;
  }

  // outlines that tremble when a circle is struck, and the waves it gives off
  circles.forEach((c, i) => {
    const [dx, dy] = drift(i), wobble = c.energy * unit * .035;
    if (c.rim) {
      g.beginPath();
      for (let k = 0; k <= 90; k++) {
        const a = k / 90 * TAU, r = c.r + wobble * (sin(a * 6) * cos(time * 11 + i) + .6 * sin(a * 3 + 1) * cos(time * 8));
        g.lineTo(c.x + dx + cos(a) * r, c.y + dy + sin(a) * r);
      }
      g.lineWidth = c.rim;
      g.stroke();
    }
    if (c.energy > .06) for (let k = 0; k < 3; k++) {
      const m = (time * .5 + k / 3 + i * .17) % 1;
      disc(c.x + dx, c.y + dy, c.r + m * unit * .75);
      g.globalAlpha = (1 - m) * min(.5, c.energy * .45);
      g.lineWidth = 1;
      g.stroke();
      g.globalAlpha = 1;
    }
  });

  for (const [group, x1, y1, x2, y2, w] of LINES) stroke([place(group, x1, y1), place(group, x2, y2)], w);

  DOTS.forEach(([group, x, y, r, color, rim], i) => {
    const host = CIRCLES.findIndex(c => c[1] === x && c[2] === y);   // a dot centered on a circle moves with it
    const [px, py] = place(group, x, y), [dx, dy] = drift(host < 0 ? i + 20 : host);
    disc(px + dx, py + dy, r * unit);
    g.fillStyle = PALETTE[color];
    g.fill();
    if (rim) { g.lineWidth = rim * unit; g.stroke(); }
  });

  // six strings, each drawn at both ends of its swing
  strings.forEach((s, i) => {
    const length = hypot(s.x1 - s.x0, s.y1 - s.y0), nx = -(s.y1 - s.y0) / length, ny = (s.x1 - s.x0) / length;
    for (const side of s.swing > .15 ? [1, -.8] : [1]) {
      const points = [];
      for (let k = 0; k <= 70; k++) {
        const m = k / 70;
        const o = side * s.swing * unit * .03 * (sin(m * Math.PI) * cos(time * (22 + i * 2)) + .5 * sin(m * Math.PI * (2 + i % 3)) * cos(time * (28 + i * 3) + s.at * 4));
        points.push([s.x0 + (s.x1 - s.x0) * m + nx * o, s.y0 + (s.y1 - s.y0) * m + ny * o]);
      }
      g.globalAlpha = side === 1 ? 1 : .35;
      stroke(points, s.width);
    }
  });
  g.globalAlpha = 1;
}

function frame(ms) {
  requestAnimationFrame(frame);
  const dt = min((ms - last) / 1000, .05);
  last = ms;
  if (!visible || stillness.matches || !circles.length) return;
  time += dt;
  const playing = now >= 0 && !audio.paused, levels = playing && songs[now].levels;
  const loud = !playing ? 0 : levels ? (levels[floor(audio.currentTime * 10)] || 0) / 9 : .45 + .25 * sin(time * 4);
  circles.forEach((c, i) => {
    const goal = playing ? loud * (.75 + .45 * sin(time * 1.1 + i * 2.1)) : 0;
    c.energy += (goal - c.energy) * min(1, dt * (playing ? 8 : 1.6));
  });
  strings.forEach((s, i) => {
    const goal = playing ? loud * (1.6 + sin(time * 2.3 + i * 1.7)) : .12;
    s.swing += (goal - s.swing) * min(1, dt * (playing ? 8 : 1.5));
  });
  draw();
}

/* ---------- Plucking ---------- */
let sound, before = null;

function ring(pitch) {
  if (!sound || !audio.paused) return;   // never over a song
  const t = sound.currentTime, tone = sound.createOscillator(), soft = sound.createBiquadFilter(), gain = sound.createGain();
  tone.type = 'triangle';
  tone.frequency.value = pitch;
  soft.type = 'lowpass';
  soft.frequency.setValueAtTime(pitch * 9, t);
  soft.frequency.exponentialRampToValueAtTime(pitch * 1.5, t + .9);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(.16, t + .006);
  gain.gain.exponentialRampToValueAtTime(.0005, t + 2.4);
  tone.connect(soft).connect(gain).connect(sound.destination);
  tone.start(t);
  tone.stop(t + 2.5);
}

const above = (s, x, y) => y - (s.y0 + (s.y1 - s.y0) * (x - s.x0) / (s.x1 - s.x0));
const point = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

function pluck(s, x, audible) {
  s.swing = min(s.swing + 3, 5);
  s.at = x / W;
  if (audible) ring(s.pitch);
}

canvas.onpointermove = e => {
  const p = point(e);
  if (before) for (const s of strings) if (above(s, ...before) * above(s, ...p) < 0) pluck(s, p[0], e.buttons > 0);
  before = p;
};
canvas.onpointerleave = () => { before = null; };
canvas.onpointerdown = e => { before = point(e); };
canvas.onclick = e => {
  try {
    sound ??= new (window.AudioContext || window.webkitAudioContext)();
    sound.resume();
  } catch { /* no sound here; the strings still move */ }
  const [x, y] = point(e), far = s => abs(above(s, x, y));
  const nearest = strings.reduce((a, b) => far(b) < far(a) ? b : a);
  if (far(nearest) < 10) return pluck(nearest, x, true);
  const hit = circles.filter(c => hypot(x - c.x, y - c.y) < c.r).sort((a, b) => a.r - b.r)[0];
  if (!hit) return pluck(nearest, x, true);
  hit.energy = 1.6;
  ring([164.8, 196, 220, 246.9, 293.7, 329.6, 392][min(6, floor(2.2 / (hit.r / unit + .25)))]);   // small circles sound higher
};

new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(canvas);
resize();
requestAnimationFrame(frame);
}
