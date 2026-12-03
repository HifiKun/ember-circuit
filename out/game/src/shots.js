// Screenshot staging: ?shot=start|play|battle|end (with &seed=N) paints one
// fixed scene instead of running the loop, then sets window.__shotReady.
// The scenes are the game's own code rendering its own world, so the
// screenshots are real renders of the game.
import { poseCar } from './car.js';

export function stageShot(name, world, render, hud) {
  const s = world.state;
  const { track, player, rivals } = world;
  const paint = () => {
    // Snap the chase camera onto the car first (one frame with a huge dt),
    // then ease for a few frames so the shot is framed, not mid-flight.
    render.frame(world, 10, 1.2);
    for (let i = 0; i < 45; i += 1) render.frame(world, 1 / 60, 1.2 + i / 60);
  };
  const screenEl = document.getElementById('screen');
  const liftCard = () => {
    if (screenEl) {
      screenEl.style.alignItems = 'flex-start';
      screenEl.style.paddingTop = '72px';
    }
  };
  const place = (car, distance, offset, speed) => {
    car.distance = distance;
    car.prevDistance = distance;
    car.offset = offset;
    car.speed = speed;
    car.heading = 0;
    car.steer = 0;
    poseCar(car, track);
  };

  if (name === 'start') {
    // On the grid under the gantry, title card up, all four cars in view.
    place(player, 2, 0, 0);
    place(rivals[0], -7, -4.5, 0);
    place(rivals[1], -7, 4.5, 0);
    place(rivals[2], -16, 0, 0);
    s.raceMs = 0;
    s.lap = 1;
    s.position = 4;
    liftCard();
    hud.showScreen(hud.titleScreen(87432));
    hud.update(world);
    paint();
  } else if (name === 'play') {
    // Lap 2, flat out on the sweeper: HUD live, speed high, rivals ahead.
    const d = track.length * 0.42;
    place(player, d, 2.5, 52);
    place(rivals[0], d + 26, -3, 50);
    place(rivals[1], d + 9, 3.5, 51);
    place(rivals[2], d - 18, -2, 49);
    player.lap = 2;
    player.bestLapMs = 87432;
    s.raceMs = 128400;
    s.lap = 2;
    s.position = 3;
    hud.showScreen('');
    hud.update(world);
    paint();
  } else if (name === 'battle') {
    // Wheel to wheel into the hairpin: the overtake moment, all four cars close.
    const d = track.length * 0.68;
    place(player, d, -1.5, 34);
    player.steer = 0.4;
    player.heading = 0.12;
    place(rivals[0], d + 4, 3.2, 33);
    place(rivals[1], d - 3, -4.2, 35);
    place(rivals[2], d + 14, 0.5, 32);
    player.lap = 2;
    s.raceMs = 201750;
    s.lap = 2;
    s.position = 2;
    hud.showScreen('');
    hud.update(world);
    paint();
  } else {
    // The finish: crossing the line first, results card up, gantry overhead.
    place(player, track.length - 6, 0, 46);
    place(rivals[0], track.length - 38, -3, 48);
    place(rivals[1], track.length - 52, 3.5, 47);
    place(rivals[2], track.length - 71, -1, 49);
    player.lap = 3;
    player.finished = true;
    player.finishMs = 274180;
    player.bestLapMs = 86120;
    rivals[0].finished = true;
    rivals[0].finishMs = 276540;
    rivals[1].finishMs = 278910;
    rivals[2].finishMs = 281220;
    player.progress = 3 * track.length + player.distance;
    rivals.forEach((r, i) => {
      r.finished = true;
      r.progress = 2 * track.length + r.distance;
    });
    s.raceMs = 274180;
    s.lap = 3;
    s.position = 1;
    s.phase = 'over';
    liftCard();
    hud.showScreen(hud.endScreen(world, true));
    hud.update(world);
    paint();
  }
  window.__shotReady = true;
}
