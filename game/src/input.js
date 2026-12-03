// Keyboard and mouse input. Arrows or WASD drive, Space confirms, P pauses,
// R restarts, M mutes, C changes the camera. Clicking the start button counts
// as a confirm, so the game is playable with mouse alone on the menus.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_CAMERA = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;

  const keyMap = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  function onKeyDown(event) {
    const name = keyMap[event.code];
    if (name) {
      keys.add(name);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'KeyC') {
      actions |= ACTION_CAMERA;
    }
  }

  function onKeyUp(event) {
    const name = keyMap[event.code];
    if (name) keys.delete(name);
  }

  function onPointerDown(event) {
    if (event.target === canvas) actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    controls() {
      return {
        throttle: keys.has('up'),
        brake: keys.has('down'),
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
