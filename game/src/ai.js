// Rival drivers: a small FSM (RACE, with a CATCH-UP nudge) over waypoint
// steering. Each rival chases a point ahead on the centreline, holds its own
// racing line, and rubber-bands gently so the pack stays a race, not a
// procession. Perception is one fact — the gap to the player — read at 5 Hz.
import { AI, TRACK } from './config.js';
import { CAR_COLORS, createCarState, poseCar } from './car.js';

export function createRivals(track) {
  const rivals = [];
  for (let i = 0; i < AI.count; i += 1) {
    const car = createCarState(CAR_COLORS.rivals[i], -14 - i * 9, -4 + i * 4);
    car.baseSpeed = AI.baseSpeeds[i];
    car.targetSpeed = car.baseSpeed;
    car.racingLine = -4 + i * 4;
    car.mode = 'RACE';
    car.senseAt = 0;
    rivals.push(car);
  }
  return rivals;
}

// Steer a rival toward a look-ahead point on its racing line.
function steerToward(car, track, dt) {
  const ahead = track.frameAt(car.distance + AI.lookAhead);
  const targetX = ahead.point.x + ahead.left.x * car.racingLine;
  const targetZ = ahead.point.z + ahead.left.z * car.racingLine;
  const me = track.frameAt(car.distance);
  const myX = me.point.x + me.left.x * car.offset;
  const myZ = me.point.z + me.left.z * car.offset;
  const dx = targetX - myX;
  const dz = targetZ - myZ;
  // Lateral error in the track frame: positive means the target is left.
  const lateral = dx * me.left.x + dz * me.left.z;
  const desiredOffset = Math.max(-TRACK.halfWidth + 1, Math.min(TRACK.halfWidth - 1, car.offset + lateral * 0.9));
  car.offset += (desiredOffset - car.offset) * Math.min(1, 3.2 * dt);
  car.heading = Math.max(-0.2, Math.min(0.2, lateral * 0.012));
}

export function stepRivals(rivals, player, dt, track, nowMs) {
  for (const car of rivals) {
    // Perception at 5 Hz: the gap to the player decides the mode.
    if (nowMs - car.senseAt > 200) {
      car.senseAt = nowMs;
      const gap = player.progress - car.progress;
      if (gap > 60) car.mode = 'CATCH_UP';
      else if (gap < -60) car.mode = 'CRUISE';
      else car.mode = 'RACE';
    }
    let target = car.baseSpeed;
    if (car.mode === 'CATCH_UP') target = car.baseSpeed * (1 + AI.rubberBand);
    if (car.mode === 'CRUISE') target = car.baseSpeed * (1 - AI.rubberBand * 0.7);
    car.targetSpeed += (target - car.targetSpeed) * Math.min(1, dt * 1.5);
    car.speed += (car.targetSpeed - car.speed) * Math.min(1, dt * 0.9);
    car.prevDistance = car.distance;
    car.distance += car.speed * dt;
    steerToward(car, track, dt);
    car.progress = (car.lap - 1) * track.length + car.distance;
    poseCar(car, track);
  }
}

// Lap wrap shared by every car: crossing the line advances the lap.
export function wrapLap(car, track) {
  if (car.distance >= track.length) {
    car.distance -= track.length;
    car.prevDistance -= track.length;
    car.lap += 1;
    return true;
  }
  if (car.distance < 0) {
    car.distance += track.length;
    car.prevDistance += track.length;
    car.lap -= 1;
    return false;
  }
  return false;
}
