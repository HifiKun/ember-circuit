// The renderer: scene, sun, sky and the chase camera. Two cameras — a low
// chase cam and a high wide cam — toggled with C. The camera eases behind
// the player instead of snapping, so the drive feels smooth.
import * as THREE from '../vendor/three.module.min.js';
import { buildTrack } from './track.js';

export function createRenderer(canvas, seed) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b5d6);
  scene.fog = new THREE.Fog(0x87b5d6, 260, 700);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1200);

  const sun = new THREE.DirectionalLight(0xfff2d9, 2.4);
  sun.position.set(120, 180, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.camera.far = 600;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x4d8a3f, 0.9));

  const track = buildTrack(seed);
  scene.add(track.group);

  // Clouds: flat white blobs drifting slowly above the circuit.
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const clouds = [];
  for (let i = 0; i < 14; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let j = 0; j < puffs; j += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(9 + j * 2, 7, 6), cloudMat);
      puff.position.set(j * 10 - puffs * 5, (j % 2) * 2, (j % 3) * 6 - 6);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    cloud.position.set(-280 + i * 42, 95 + (i % 4) * 12, -240 + (i * 53) % 480);
    scene.add(cloud);
    clouds.push(cloud);
  }

  let mode = 'chase';
  const camPos = new THREE.Vector3(0, 8, -14);
  const camLook = new THREE.Vector3();

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);

  return {
    track,
    scene,
    toggleCamera() {
      mode = mode === 'chase' ? 'wide' : 'chase';
      return mode;
    },
    addCar(car) {
      scene.add(car.mesh.group);
    },
    frame(world, dt, elapsed) {
      const player = world.player;
      const f = track.frameAt(player.distance);
      const px = f.point.x + f.left.x * player.offset;
      const pz = f.point.z + f.left.z * player.offset;
      const yaw = Math.atan2(f.tangent.x, f.tangent.z) + player.heading;
      const backX = -Math.sin(yaw);
      const backZ = -Math.cos(yaw);
      let targetPos;
      let targetLook;
      if (mode === 'chase') {
        targetPos = new THREE.Vector3(px + backX * 9.5, 4.1, pz + backZ * 9.5);
        targetLook = new THREE.Vector3(px - backX * 8, 1.3, pz - backZ * 8);
      } else {
        targetPos = new THREE.Vector3(px + backX * 26, 15, pz + backZ * 26);
        targetLook = new THREE.Vector3(px, 1, pz);
      }
      const ease = Math.min(1, dt * 5);
      camPos.lerp(targetPos, ease);
      camLook.lerp(targetLook, Math.min(1, dt * 7));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      for (const cloud of clouds) {
        cloud.position.x += dt * 1.2;
        if (cloud.position.x > 300) cloud.position.x = -300;
      }
      renderer.render(scene, camera);
    },
  };
}
