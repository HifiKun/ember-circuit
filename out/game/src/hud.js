// The HUD: DOM over the canvas — lap counter, speed readout, position,
// race timer, best lap and a live minimap. The title and results screens
// are cards in the same overlay.
import { TRACK } from './config.js';
import { formatTime } from './world.js';

export const HUD_CSS = `
  #hud-root { position: fixed; inset: 0; pointer-events: none; font-family: 'Segoe UI', system-ui, sans-serif; color: #f5f2e8; }
  .hud-top { position: absolute; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
  .hud-box { background: rgba(12, 14, 18, 0.72); border: 1px solid rgba(245, 242, 232, 0.25); border-radius: 10px; padding: 8px 14px; }
  .hud-lap { font-size: 26px; font-weight: 800; letter-spacing: 1px; }
  .hud-lap small { font-size: 14px; font-weight: 600; opacity: 0.75; }
  .hud-time { font-size: 15px; margin-top: 2px; opacity: 0.9; font-variant-numeric: tabular-nums; }
  .hud-pos { font-size: 34px; font-weight: 800; color: #ffb703; text-align: center; line-height: 1; }
  .hud-pos small { display: block; font-size: 12px; color: #f5f2e8; letter-spacing: 2px; margin-top: 2px; }
  .hud-speed { position: absolute; right: 16px; bottom: 16px; text-align: right; }
  .hud-speed .num { font-size: 54px; font-weight: 800; line-height: 0.95; font-variant-numeric: tabular-nums; }
  .hud-speed .unit { font-size: 15px; opacity: 0.8; }
  .hud-speed .best { font-size: 13px; margin-top: 4px; opacity: 0.85; font-variant-numeric: tabular-nums; }
  #minimap { position: absolute; left: 16px; bottom: 16px; background: rgba(12, 14, 18, 0.72); border: 1px solid rgba(245, 242, 232, 0.25); border-radius: 10px; }
  .hud-msg { position: absolute; top: 22%; left: 0; right: 0; text-align: center; font-size: 64px; font-weight: 900; color: #ffb703; text-shadow: 0 3px 0 rgba(0,0,0,0.45); letter-spacing: 3px; }
  #screen { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
  .card { background: rgba(12, 14, 18, 0.86); border: 1px solid rgba(255, 183, 3, 0.55); border-radius: 16px; padding: 28px 36px; text-align: center; max-width: 560px; pointer-events: auto; }
  .card h1 { margin: 0 0 4px; font-size: 44px; letter-spacing: 3px; color: #ffb703; }
  .card h2 { margin: 0 0 10px; font-size: 20px; letter-spacing: 2px; color: #f5f2e8; }
  .card p { margin: 8px 0; font-size: 16px; line-height: 1.5; }
  .card .sub { opacity: 0.85; }
  .card .big { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .card .go { font-size: 17px; color: #ffb703; font-weight: 700; }
  .card .keys { font-size: 14px; opacity: 0.8; }
  .card .keys b { color: #ffb703; }
  .card button { margin-top: 12px; padding: 12px 30px; font-size: 18px; font-weight: 800; letter-spacing: 1px; color: #14161a; background: #ffb703; border: 0; border-radius: 10px; cursor: pointer; }
`;

const POSITION_SUFFIX = ['1st', '2nd', '3rd', '4th'];

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-box"><div class="hud-lap">LAP <span id="hud-lap">1</span><small>/3</small></div>
      <div class="hud-time" id="hud-time">0:00.000</div></div>
      <div class="hud-box"><div class="hud-pos"><span id="hud-pos">4th</span><small>POSITION</small></div></div>
    </div>
    <div class="hud-msg" id="hud-msg"></div>
    <canvas id="minimap" width="220" height="160"></canvas>
    <div class="hud-speed hud-box"><div class="num"><span id="hud-speed">0</span> <span class="unit">km/h</span></div>
    <div class="best" id="hud-best">BEST LAP --:--.---</div></div>
    <div id="screen"></div>`;

  const lapEl = root.querySelector('#hud-lap');
  const timeEl = root.querySelector('#hud-time');
  const posEl = root.querySelector('#hud-pos');
  const speedEl = root.querySelector('#hud-speed');
  const bestEl = root.querySelector('#hud-best');
  const msgEl = root.querySelector('#hud-msg');
  const screenEl = root.querySelector('#screen');
  const mapEl = root.querySelector('#minimap');
  const mapCtx = mapEl.getContext('2d');

  function drawMinimap(track, cars) {
    const pts = track.samples;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const pad = 14;
    const sx = (220 - pad * 2) / (maxX - minX);
    const sz = (160 - pad * 2) / (maxZ - minZ);
    const s = Math.min(sx, sz);
    const ox = pad + ((220 - pad * 2) - (maxX - minX) * s) / 2;
    const oy = pad + ((160 - pad * 2) - (maxZ - minZ) * s) / 2;
    const toMap = (x, z) => [ox + (x - minX) * s, oy + (z - minZ) * s];
    mapCtx.clearRect(0, 0, 220, 160);
    mapCtx.beginPath();
    pts.forEach((p, i) => {
      const [mx, my] = toMap(p.x, p.z);
      if (i === 0) mapCtx.moveTo(mx, my);
      else mapCtx.lineTo(mx, my);
    });
    mapCtx.closePath();
    mapCtx.strokeStyle = '#f5f2e8';
    mapCtx.lineWidth = 5;
    mapCtx.stroke();
    mapCtx.strokeStyle = '#e8590c';
    mapCtx.lineWidth = 2;
    mapCtx.stroke();
    cars.forEach((car, i) => {
      const f = track.frameAt(car.distance);
      const x = f.point.x + f.left.x * car.offset;
      const z = f.point.z + f.left.z * car.offset;
      const [mx, my] = toMap(x, z);
      mapCtx.beginPath();
      mapCtx.arc(mx, my, i === 0 ? 5 : 3.5, 0, Math.PI * 2);
      mapCtx.fillStyle = i === 0 ? '#ffb703' : '#9fd8e8';
      mapCtx.fill();
      mapCtx.strokeStyle = '#14161a';
      mapCtx.lineWidth = 1;
      mapCtx.stroke();
    });
  }

  return {
    update(world) {
      const s = world.state;
      const player = world.player;
      lapEl.textContent = String(Math.min(player.lap, TRACK.laps));
      timeEl.textContent = formatTime(s.raceMs);
      posEl.textContent = POSITION_SUFFIX[s.position - 1] || `${s.position}th`;
      speedEl.textContent = String(Math.round(Math.abs(player.speed) * 3.6));
      bestEl.textContent = `BEST LAP ${formatTime(player.bestLapMs ?? s.bestLapMs)}`;
      drawMinimap(world.track, world.cars);
    },
    showMessage(text) {
      msgEl.textContent = text;
    },
    showScreen(html) {
      screenEl.innerHTML = html;
      const btn = screenEl.querySelector('button[data-action="start"]');
      if (btn) btn.addEventListener('click', () => btn.dispatchEvent(new CustomEvent('race-start', { bubbles: true })));
    },
    titleScreen(bestMs) {
      return `<div class="card"><h1>EMBER CIRCUIT</h1>
        <h2>3 LAPS &middot; 4 DRIVERS &middot; ONE WINNER</h2>
        <p class="sub">A low-poly sprint around the Ember Circuit. Beat three rivals to the
        checkered flag &mdash; stay on the asphalt, the grass is slow.</p>
        <p class="big">BEST LAP ${formatTime(bestMs)}</p>
        <p class="keys"><b>W / &uarr;</b> accelerate &nbsp; <b>S / &darr;</b> brake &nbsp;
        <b>A D / &larr; &rarr;</b> steer &nbsp; <b>C</b> camera &nbsp; <b>P</b> pause &nbsp; <b>M</b> mute</p>
        <button data-action="start">START RACE</button>
        <p class="go">or press Space</p></div>`;
    },
    endScreen(world, won) {
      const s = world.state;
      const p = world.player;
      const rows = [...world.cars]
        .sort((a, b) => b.progress - a.progress)
        .map((car, i) => {
          const name = car === p ? 'YOU (Ember)' : `Rival ${i}`;
          const time = car.finished ? formatTime(car.finishMs) : 'DNF';
          return `<p class="sub">${i + 1}. ${name} &mdash; ${time}</p>`;
        })
        .join('');
      return `<div class="card"><h1>${won ? 'YOU WIN!' : 'RACE OVER'}</h1>
        <h2>EMBER CIRCUIT &middot; 3 LAPS</h2>
        <p class="big">Finished ${POSITION_SUFFIX[s.position - 1]} &middot; ${formatTime(p.finishMs)}</p>
        <p class="sub">Best lap ${formatTime(p.bestLapMs)}</p>
        ${rows}
        <button data-action="start">RACE AGAIN</button>
        <p class="go">or press Space</p></div>`;
    },
  };
}
