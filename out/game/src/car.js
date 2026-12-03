// The cars: low-poly racers built from boxes and cylinders, and the arcade
// driving model that moves them along the track. A car is a point on the
// centreline plus a lateral offset; the model is only the paint on top.
import * as THREE from '../vendor/three.module.min.js';
import { PLAYER, TRACK } from './config.js';

export const CAR_COLORS = {
  player: 0xe8590c,
  rivals: [0x0b7285, 0x7048e8, 0x74b816],
};

export function buildCarMesh(color) {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: 0.15, metalness: 0.6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.2), bodyMat);
  body.position.y = 0.55;
  body.castShadow = true;
  car.add(body);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.9), bodyMat);
  nose.position.set(0, 0.42, 2.3);
  nose.castShadow = true;
  car.add(nose);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 1.7), glassMat);
  cabin.position.set(0, 1.05, -0.25);
  cabin.castShadow = true;
  car.add(cabin);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), darkMat);
  spoiler.position.set(0, 1.15, -2.0);
  spoiler.castShadow = true;
  car.add(spoiler);
  for (const side of [-0.8, 0.8]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.4), darkMat);
    fin.position.set(side, 0.95, -2.0);
    car.add(fin);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [x, z] of [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.35], [0.95, -1.35]]) {
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.position.set(x, 0.42, z);
    wheel.castShadow = true;
    car.add(wheel);
    wheels.push(wheel);
  }

  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff3bf, emissive: 0xffec99, emissiveIntensity: 0.7 });
  for (const side of [-0.55, 0.55]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.08), lightMat);
    lamp.position.set(side, 0.55, 2.72);
    car.add(lamp);
  }
  return { group: car, wheels };
}

// A car's race state. `distance` runs along the centreline; `offset` is the
// lateral position (-halfWidth..halfWidth stays on asphalt).
export function createCarState(color, distance, offset) {
  return {
    distance,
    offset,
    speed: 0,
    heading: 0,
    steer: 0,
    lap: 1,
    lapStart: 0,
    lastLapMs: null,
    bestLapMs: null,
    totalMs: 0,
    finished: false,
    finishMs: null,
    progress: distance,
    mesh: buildCarMesh(color),
    prevDistance: distance,
  };
}

// Place the mesh from the state and the track frame.
export function poseCar(car, track) {
  const f = track.frameAt(car.distance);
  const x = f.point.x + f.left.x * car.offset;
  const z = f.point.z + f.left.z * car.offset;
  car.mesh.group.position.set(x, 0, z);
  const yaw = Math.atan2(f.tangent.x, f.tangent.z) + car.heading;
  car.mesh.group.rotation.y = yaw;
  // Lean into corners and squat under acceleration: cheap game feel.
  car.mesh.group.rotation.z = -car.steer * 0.06;
  car.mesh.group.rotation.x = Math.min(0.02, Math.max(-0.03, -car.speed * 0.0002));
  for (const wheel of car.mesh.wheels) {
    wheel.rotation.x += car.speed * 0.016;
  }
}

// One fixed step of the player's arcade model.
export function stepPlayer(car, dt, controls, track) {
  const p = PLAYER;
  if (controls.throttle) car.speed += p.accel * dt;
  if (controls.brake) car.speed -= p.brake * dt;
  const onTrack = Math.abs(car.offset) <= TRACK.halfWidth;
  const drag = onTrack ? p.drag : p.offTrackDrag;
  car.speed -= car.speed * drag * dt * 0.35;
  if (car.speed > p.maxSpeed) car.speed = p.maxSpeed;
  if (!onTrack && car.speed > p.offTrackMax) car.speed = Math.max(p.offTrackMax, car.speed - 30 * dt);
  if (car.speed < -p.maxReverse) car.speed = -p.maxReverse;
  if (!controls.throttle && !controls.brake && Math.abs(car.speed) < 0.6) car.speed = 0;

  // Steering: full lock at low speed, gentler as speed rises.
  const steerTarget = controls.steer * p.steerMax * Math.max(0.35, 1 - Math.abs(car.speed) / (p.maxSpeed * 1.6));
  car.steer += (steerTarget - car.steer) * Math.min(1, p.steerSpeed * dt);
  const speedFactor = Math.min(1, Math.abs(car.speed) / 12);
  car.heading += car.steer * speedFactor * (car.speed >= 0 ? 1 : -1) * dt * 1.9;

  car.prevDistance = car.distance;
  car.distance += car.speed * dt;
  // The heading bends the path: lateral drift follows the steering angle.
  car.offset += Math.sin(car.heading) * car.speed * dt;
  const maxOffset = TRACK.halfWidth + 9;
  if (car.offset > maxOffset) {
    car.offset = maxOffset;
    car.heading *= 0.5;
    car.speed *= 0.985;
  } else if (car.offset < -maxOffset) {
    car.offset = -maxOffset;
    car.heading *= 0.5;
    car.speed *= 0.985;
  }
  // Heading eases back to the track direction when the wheel is straight.
  car.heading += (0 - car.heading) * Math.min(1, p.grip * dt * 0.25);
  car.progress = (car.lap - 1) * track.length + car.distance;
  poseCar(car, track);
}
