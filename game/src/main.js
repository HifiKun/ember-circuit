// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, countdown, race and over.
// ?seed=N fixes the scenery. ?shot=start|play|battle|end (with &seed=N)
// stages that scene instead of running the loop and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, RACE, SEED_DEFAULT, STEP, TRACK } from './config.js';
import { createWorld, formatTime, resetRace, stepWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CAMERA, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { HUD_CSS, createHud } from './hud.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : SEED_DEFAULT;

const style = document.createElement('style');
style.textContent = HUD_CSS;
document.head.appendChild(style);

const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud-root');
const hud = createHud(hudRoot);
const render = createRenderer(canvas, seed);
const world = createWorld(render.track);
for (const car of world.cars) render.addCar(car);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

if (shot) {
  stageShot(shot, world, render, hud);
} else {
  runGame();
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let lastCount = RACE.countdownSeconds + 1;
  let raceStartAt = 0;

  function startRace() {
    audio.unlock();
    resetRace(world);
    screen = 'countdown';
    lastCount = RACE.countdownSeconds + 1;
    raceStartAt = performance.now();
    hud.showScreen('');
    hud.showMessage(String(RACE.countdownSeconds));
    audio.beep(false);
  }

  function endRace(won) {
    screen = 'over';
    if (world.player.bestLapMs !== null && (best === 0 || world.player.bestLapMs < best)) {
      best = world.player.bestLapMs;
      saveBest(best);
    }
    hud.showMessage('');
    hud.showScreen(hud.endScreen(world, won));
    audio.fanfare();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    elapsed += dt;

    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      world.state.message = muted ? 'Sound muted' : 'Sound on';
    }
    if (actions & ACTION_CAMERA) render.toggleCamera();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === 'title' || screen === 'over') startRace();
      else if (screen === 'paused') {
        screen = 'race';
        hud.showScreen('');
      }
    }
    if (actions & ACTION_PAUSE && screen === 'race') {
      screen = 'paused';
      hud.showScreen(`<div class="card"><h1>PAUSED</h1>
        <p class="sub">Lap ${world.state.lap}/${TRACK.laps} &middot; ${formatTime(world.state.raceMs)}</p>
        <p class="go">Press P or Space to keep racing</p></div>`);
    } else if (actions & ACTION_PAUSE && screen === 'paused') {
      screen = 'race';
      hud.showScreen('');
    }
    if (actions & ACTION_RESTART && (screen === 'race' || screen === 'paused' || screen === 'over')) startRace();

    if (screen === 'countdown') {
      const count = RACE.countdownSeconds - Math.floor((now - raceStartAt) / 1000);
      if (count !== lastCount) {
        lastCount = count;
        if (count > 0) {
          hud.showMessage(String(count));
          audio.beep(false);
        } else {
          hud.showMessage('GO!');
          audio.beep(true);
          world.state.phase = 'race';
          screen = 'race';
          world.player.lapStart = 0;
          for (const car of world.cars) car.lapStart = 0;
          setTimeout(() => hud.showMessage(''), 700);
        }
      }
    }

    if (screen === 'race') {
      accumulator += dt;
      while (accumulator >= STEP) {
        const events = stepWorld(world, STEP, input.controls(), performance.now());
        if (events & EVENT_LAP) audio.lap();
        if (events & EVENT_FINISH) endRace(world.state.position === 1);
        accumulator -= STEP;
        if (screen !== 'race') break;
      }
      audio.engine(Math.abs(world.player.speed) / 58);
    }

    // The title card is painted once at boot (below); repainting it every
    // frame would replace the start button under the mouse.
    render.frame(world, dt, elapsed);
    hud.update(world);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'race') {
      screen = 'paused';
      hud.showScreen(`<div class="card"><h1>PAUSED</h1><p class="go">Press P or Space to keep racing</p></div>`);
    }
  });

  // The start button dispatches a custom event the loop can hear.
  hudRoot.addEventListener('race-start', () => {
    audio.unlock();
    if (screen === 'title' || screen === 'over') startRace();
  });

  hud.showScreen(hud.titleScreen(best));
  requestAnimationFrame(frame);
}
