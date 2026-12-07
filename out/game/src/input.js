// Input: keyboard state read every frame, never polled from an event handler mid-simulation.
// Movement is direction flags; SPACE is both pass and (held) shot; SHIFT is the sprint.
// R restarts from the full-time screen, M toggles sound, P pauses.

export const KEY_MAP = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  Space: 'kick',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

export function createInput(target) {
  const held = Object.create(null);
  const pressed = new Set();

  function onKeyDown(event) {
    const action = KEY_MAP[event.code];
    if (action) {
      held[action] = true;
      // Space and the arrows scroll the page otherwise.
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
  }

  function onKeyUp(event) {
    const action = KEY_MAP[event.code];
    if (action) {
      held[action] = false;
      event.preventDefault();
    }
  }

  function onBlur() {
    for (const key of Object.keys(held)) held[key] = false;
  }

  target.addEventListener('keydown', onKeyDown, { passive: false });
  target.addEventListener('keyup', onKeyUp, { passive: false });
  target.addEventListener('blur', onBlur);

  return {
    /** The movement/shoot flags for this frame. */
    read() {
      return {
        left: !!held.left,
        right: !!held.right,
        up: !!held.up,
        down: !!held.down,
        kick: !!held.kick,
        sprint: !!held.sprint,
      };
    },
    /** True once per press: drains the code so a held key does not repeat the action. */
    consume(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    clear() {
      for (const key of Object.keys(held)) held[key] = false;
      pressed.clear();
    },
  };
}
