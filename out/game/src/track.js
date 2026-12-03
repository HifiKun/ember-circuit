// The circuit: a closed Catmull-Rom loop, its asphalt ribbon, kerbs, the
// start gantry and the scenery that makes it recognisable from one shot.
// Everything is placed from the same sampled centreline the cars drive on,
// so the track the player sees is exactly the track the physics uses.
import * as THREE from '../vendor/three.module.min.js';
import { TRACK } from './config.js';
import { createRandom } from './random.js';

// Control points of the Ember Circuit: a fast main straight, a hairpin,
// an S-curve and a long sweeper back to the line.
const CONTROL_POINTS = [
  [0, 0, -190],
  [95, 0, -175],
  [165, 0, -120],
  [175, 0, -35],
  [130, 0, 35],
  [55, 0, 55],
  [-15, 0, 110],
  [-95, 0, 140],
  [-165, 0, 105],
  [-185, 0, 20],
  [-150, 0, -70],
  [-80, 0, -140],
];

export function buildTrack(seed) {
  const rand = createRandom(seed);
  const curve = new THREE.CatmullRomCurve3(
    CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    true,
    'centripetal',
  );
  const samples = curve.getSpacedPoints(TRACK.samples);
  // getSpacedPoints repeats the first point at the end for a closed curve.
  samples.pop();
  const length = curve.getLength();
  const cumulative = [0];
  for (let i = 1; i < samples.length; i += 1) {
    cumulative.push(cumulative[i - 1] + samples[i].distanceTo(samples[i - 1]));
  }
  cumulative.push(length);

  function pointAt(distance) {
    const d = ((distance % length) + length) % length;
    let lo = 0;
    let hi = cumulative.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cumulative[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    const seg = cumulative[lo + 1] - cumulative[lo] || 1;
    const t = (d - cumulative[lo]) / seg;
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    return new THREE.Vector3().lerpVectors(a, b, t);
  }

  function tangentAt(distance) {
    const a = pointAt(distance - 1);
    const b = pointAt(distance + 1);
    return b.sub(a).normalize();
  }

  function frameAt(distance) {
    const p = pointAt(distance);
    const t = tangentAt(distance);
    const left = new THREE.Vector3(-t.z, 0, t.x).normalize();
    return { point: p, tangent: t, left };
  }

  // Nearest sample index to a world position, for lap progress and ranking.
  function nearestIndex(x, z) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < samples.length; i += 1) {
      const dx = samples[i].x - x;
      const dz = samples[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function distanceAtIndex(i) {
    return cumulative[i % samples.length];
  }

  const group = new THREE.Group();

  // Asphalt ribbon, built as a triangle strip along the centreline.
  const positions = [];
  const uvs = [];
  const indices = [];
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x33363c, roughness: 0.94 });
  for (let i = 0; i <= samples.length; i += 1) {
    const idx = i % samples.length;
    const p = samples[idx];
    const next = samples[(idx + 1) % samples.length];
    const prev = samples[(idx - 1 + samples.length) % samples.length];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const lx = -tz / tl;
    const lz = tx / tl;
    positions.push(p.x - lx * TRACK.halfWidth, 0.02, p.z - lz * TRACK.halfWidth);
    positions.push(p.x + lx * TRACK.halfWidth, 0.02, p.z + lz * TRACK.halfWidth);
    uvs.push(0, i / 24, 1, i / 24);
    if (i < samples.length) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  ribbonGeo.setIndex(indices);
  ribbonGeo.computeVertexNormals();
  const ribbon = new THREE.Mesh(ribbonGeo, asphalt);
  ribbon.receiveShadow = true;
  group.add(ribbon);

  // Centre dashes: short white quads every few metres down the middle.
  const dashGeo = new THREE.PlaneGeometry(0.5, 3);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf5f2e8, roughness: 0.8 });
  const dashCount = Math.floor(length / 12);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < dashCount; i += 1) {
    const d = i * 12;
    const f = frameAt(d);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    q.setFromAxisAngle(up, yaw);
    m4.compose(new THREE.Vector3(f.point.x, 0.05, f.point.z), q, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, m4);
  }
  group.add(dashes);

  // Kerbs: alternating red and white blocks hugging both edges.
  const kerbGeo = new THREE.BoxGeometry(1.6, 0.12, 4);
  const kerbRed = new THREE.MeshStandardMaterial({ color: 0xd23b2e, roughness: 0.85 });
  const kerbWhite = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.85 });
  const kerbCount = Math.floor(length / 4);
  const kerbsL = new THREE.InstancedMesh(kerbGeo, kerbRed, kerbCount);
  const kerbsR = new THREE.InstancedMesh(kerbGeo, kerbWhite, kerbCount);
  const kerbAlt = new THREE.InstancedMesh(kerbGeo, kerbWhite, kerbCount);
  const kerbAlt2 = new THREE.InstancedMesh(kerbGeo, kerbRed, kerbCount);
  for (let i = 0; i < kerbCount; i += 1) {
    const d = i * 4;
    const f = frameAt(d);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    q.setFromAxisAngle(up, yaw);
    const leftPos = new THREE.Vector3(
      f.point.x + f.left.x * (TRACK.halfWidth + 0.8),
      0.06,
      f.point.z + f.left.z * (TRACK.halfWidth + 0.8),
    );
    const rightPos = new THREE.Vector3(
      f.point.x - f.left.x * (TRACK.halfWidth + 0.8),
      0.06,
      f.point.z - f.left.z * (TRACK.halfWidth + 0.8),
    );
    m4.compose(leftPos, q, new THREE.Vector3(1, 1, 1));
    (i % 2 === 0 ? kerbsL : kerbAlt).setMatrixAt(i, m4);
    m4.compose(rightPos, q, new THREE.Vector3(1, 1, 1));
    (i % 2 === 0 ? kerbsR : kerbAlt2).setMatrixAt(i, m4);
  }
  // Hide the unused half of each alternating mesh by scaling those instances to zero.
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < kerbCount; i += 1) {
    if (i % 2 !== 0) kerbsL.setMatrixAt(i, zero);
    if (i % 2 !== 0) kerbsR.setMatrixAt(i, zero);
    if (i % 2 === 0) kerbAlt.setMatrixAt(i, zero);
    if (i % 2 === 0) kerbAlt2.setMatrixAt(i, zero);
  }
  group.add(kerbsL, kerbsR, kerbAlt, kerbAlt2);

  // Start/finish gantry: two posts, a beam and a checkered banner over the line.
  const gantry = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.6, metalness: 0.4 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), postMat);
    post.position.set(side * (TRACK.halfWidth + 1.6), 3.5, 0);
    post.castShadow = true;
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry((TRACK.halfWidth + 1.6) * 2 + 0.8, 1.1, 0.8), postMat);
  beam.position.set(0, 7, 0);
  beam.castShadow = true;
  gantry.add(beam);
  // Checkered banner texture, painted on a canvas — no image files needed.
  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 256;
  bannerCanvas.height = 32;
  const bctx = bannerCanvas.getContext('2d');
  for (let x = 0; x < 16; x += 1) {
    for (let y = 0; y < 2; y += 1) {
      bctx.fillStyle = (x + y) % 2 === 0 ? '#111111' : '#f5f2e8';
      bctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry((TRACK.halfWidth + 1.6) * 2, 1.6),
    new THREE.MeshBasicMaterial({ map: bannerTex }),
  );
  banner.position.set(0, 5.6, 0);
  gantry.add(banner);
  const start = frameAt(0);
  const startYaw = Math.atan2(start.tangent.x, start.tangent.z);
  gantry.position.copy(start.point);
  gantry.rotation.y = startYaw;
  group.add(gantry);

  // Checkered start line painted on the asphalt.
  const lineCanvas = document.createElement('canvas');
  lineCanvas.width = 128;
  lineCanvas.height = 16;
  const lctx = lineCanvas.getContext('2d');
  for (let x = 0; x < 16; x += 1) {
    for (let y = 0; y < 2; y += 1) {
      lctx.fillStyle = (x + y) % 2 === 0 ? '#111111' : '#f5f2e8';
      lctx.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  const lineTex = new THREE.CanvasTexture(lineCanvas);
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK.width, 2.2),
    new THREE.MeshBasicMaterial({ map: lineTex }),
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = startYaw;
  startLine.position.set(start.point.x, 0.06, start.point.z);
  group.add(startLine);

  // Grass: one big ground plane under everything.
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: 0x4d8a3f, roughness: 1 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.05;
  grass.receiveShadow = true;
  group.add(grass);

  // Pine trees, instanced, scattered well clear of the asphalt.
  const treeSpots = [];
  let guard = 0;
  while (treeSpots.length < 260 && guard < 4000) {
    guard += 1;
    const x = rand.range(-260, 260);
    const z = rand.range(-260, 260);
    const idx = nearestIndex(x, z);
    const s = samples[idx];
    if (Math.hypot(x - s.x, z - s.z) < TRACK.halfWidth + 9) continue;
    treeSpots.push([x, z, rand.range(0.8, 1.7)]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const coneGeo = new THREE.ConeGeometry(2.4, 6.5, 7);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x2e6b2f, roughness: 1, flatShading: true });
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, treeSpots.length);
  treeSpots.forEach(([x, z, scale], i) => {
    m4.compose(new THREE.Vector3(x, 1.1 * scale, z), q.identity(), new THREE.Vector3(scale, scale, scale));
    trunks.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, (2.2 + 3.1) * scale, z), q.identity(), new THREE.Vector3(scale, scale, scale));
    cones.setMatrixAt(i, m4);
  });
  trunks.castShadow = true;
  cones.castShadow = true;
  group.add(trunks, cones);

  // Grandstands near the main straight: stepped boxes with a coloured roof.
  const standMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe8590c, roughness: 0.7 });
  for (const d of [28, 52]) {
    const f = frameAt(d);
    const stand = new THREE.Group();
    for (let row = 0; row < 4; row += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(26, 1.1, 2.2), standMat);
      step.position.set(0, 0.55 + row * 1.1, row * 2.2);
      step.castShadow = true;
      stand.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(27, 0.4, 11), roofMat);
    roof.position.set(0, 6.4, 4.4);
    roof.castShadow = true;
    stand.add(roof);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    stand.position.set(
      f.point.x - f.left.x * (TRACK.halfWidth + 16),
      0,
      f.point.z - f.left.z * (TRACK.halfWidth + 16),
    );
    stand.rotation.y = yaw + Math.PI;
    group.add(stand);
  }

  // Tyre stacks marking the hairpin runoff.
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 1 });
  const tyreGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.5, 12);
  const tyreSpots = [];
  for (let d = 300; d < 420; d += 8) {
    const f = frameAt(d);
    tyreSpots.push([f.point.x + f.left.x * (TRACK.halfWidth + 3.2), f.point.z + f.left.z * (TRACK.halfWidth + 3.2)]);
    tyreSpots.push([f.point.x - f.left.x * (TRACK.halfWidth + 3.2), f.point.z - f.left.z * (TRACK.halfWidth + 3.2)]);
  }
  const tyres = new THREE.InstancedMesh(tyreGeo, tyreMat, tyreSpots.length * 3);
  let ti = 0;
  tyreSpots.forEach(([x, z]) => {
    for (let layer = 0; layer < 3; layer += 1) {
      m4.compose(new THREE.Vector3(x, 0.25 + layer * 0.5, z), q.identity(), new THREE.Vector3(1, 1, 1));
      tyres.setMatrixAt(ti, m4);
      ti += 1;
    }
  });
  group.add(tyres);

  return {
    group,
    curve,
    samples,
    length,
    pointAt,
    tangentAt,
    frameAt,
    nearestIndex,
    distanceAtIndex,
    startFrame: start,
  };
}
