// The race itself: countdown, lap timing, positions and the finish.
// The world owns the clock; the cars own their motion.
import { RACE, TRACK } from './config.js';
import { createCarState, stepPlayer, CAR_COLORS } from './car.js';
import { createRivals, stepRivals, wrapLap } from './ai.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

export function createWorld(track) {
  const player = createCarState(CAR_COLORS.player, 0, 0);
  const rivals = createRivals(track);
  const cars = [player, ...rivals];
  for (const car of cars) car.mesh.group.visible = true;
  return {
    track,
    player,
    rivals,
    cars,
    state: {
      phase: 'title',
      countdown: RACE.countdownSeconds,
      countdownAt: 0,
      raceMs: 0,
      lap: 1,
      position: 4,
      bestLapMs: null,
      message: '',
      messageAt: 0,
    },
  };
}

export function resetRace(world) {
  const { track, player, rivals } = world;
  const s = world.state;
  s.phase = 'countdown';
  s.countdown = RACE.countdownSeconds;
  s.countdownAt = 0;
  s.raceMs = 0;
  s.lap = 1;
  s.position = 4;
  s.bestLapMs = null;
  s.message = '';
  // The player starts at the back of the grid (4th) and races up through
  // the three rivals; the front row is the fastest rival.
  const grid = [2.2, -4.5, 4.5, -2.2];
  const rows = [-27, 0, -9, -18];
  const order = [player, ...rivals];
  order.forEach((car, i) => {
    car.distance = rows[i];
    car.prevDistance = rows[i];
    car.offset = grid[i];
    car.speed = 0;
    car.heading = 0;
    car.steer = 0;
    car.lap = 1;
    car.lapStart = 0;
    car.lastLapMs = null;
    car.bestLapMs = null;
    car.totalMs = 0;
    car.finished = false;
    car.finishMs = null;
    car.progress = car.distance;
    car.mode = 'RACE';
  });
}

// Rank every car by total progress; 1 is the leader.
export function rankCars(world) {
  const sorted = [...world.cars].sort((a, b) => b.progress - a.progress);
  return sorted.indexOf(world.player) + 1;
}

export function stepWorld(world, dt, controls, nowMs) {
  const s = world.state;
  const { track, player } = world;
  let events = 0;
  if (s.phase !== 'race') return events;

  s.raceMs += dt * 1000;
  stepPlayer(player, dt, controls, track);
  stepRivals(world.rivals, player, dt, track, nowMs);

  for (const car of world.cars) {
    const wrapped = wrapLap(car, track);
    if (wrapped && car === player) {
      const lapMs = s.raceMs - car.lapStart;
      car.lapStart = s.raceMs;
      car.lastLapMs = lapMs;
      if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      if (s.bestLapMs === null || lapMs < s.bestLapMs) s.bestLapMs = lapMs;
      s.lap = player.lap;
      if (player.lap > TRACK.laps) {
        player.finished = true;
        player.finishMs = s.raceMs;
        s.phase = 'over';
        events |= EVENT_FINISH;
      } else {
        events |= EVENT_LAP;
      }
    }
    if (wrapped && car !== player && car.lap > TRACK.laps && !car.finished) {
      car.finished = true;
      car.finishMs = s.raceMs;
    }
  }
  s.position = rankCars(world);
  return events;
}

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
