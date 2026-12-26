export class InputManager {
  constructor() {
    this.keys = new Set();
    this.touch = {
      forward: 0,
      steer: 0,
      sprint: false,
      jumpQueued: false,
      interactQueued: false,
      glucoseQueued: false,
      cameraModeQueued: false
    };

    this._jumpPressed = false;
    this._pausePressed = false;
    this._cameraCyclePressed = false;
    this._cameraModePressed = false;
    this._interactPressed = false;
    this._glucosePressed = false;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _isTypingInInput(e) {
    const tag = e.target?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  _onKeyDown(e) {
    if (this._isTypingInInput(e)) return;

    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) {
      if (code === 'Space') this._jumpPressed = true;
      if (code === 'Escape') this._pausePressed = true;
      if (code === 'KeyC') this._cameraCyclePressed = true;
      if (code === 'KeyV') this._cameraModePressed = true;
      if (code === 'KeyE') this._interactPressed = true;
      if (code === 'KeyF' || code === 'KeyQ') this._glucosePressed = true;
    }
    this.keys.add(code);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _onBlur() {
    this.keys.clear();
    this.touch.forward = 0;
    this.touch.steer = 0;
    this.touch.sprint = false;
  }

  getForward() {
    let f = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) f += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) f -= 0.5;
    if (Math.abs(this.touch.forward) > 0.05) {
      f = this.touch.forward;
    }
    return Math.max(-0.5, Math.min(1, f));
  }

  getSteer() {
    let s = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) s -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) s += 1;
    if (Math.abs(this.touch.steer) > 0.05) {
      s = this.touch.steer;
    }
    return Math.max(-1, Math.min(1, s));
  }

  isSprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint;
  }

  consumeJump() {
    const triggered = this._jumpPressed || this.touch.jumpQueued;
    this._jumpPressed = false;
    this.touch.jumpQueued = false;
    return triggered;
  }

  consumePause() {
    const triggered = this._pausePressed;
    this._pausePressed = false;
    return triggered;
  }

  consumeCameraCycle() {
    const triggered = this._cameraCyclePressed;
    this._cameraCyclePressed = false;
    return triggered;
  }

  consumeCameraModeToggle() {
    const triggered = this._cameraModePressed || this.touch.cameraModeQueued;
    this._cameraModePressed = false;
    this.touch.cameraModeQueued = false;
    return triggered;
  }

  consumeInteract() {
    const triggered = this._interactPressed || this.touch.interactQueued;
    this._interactPressed = false;
    this.touch.interactQueued = false;
    return triggered;
  }

  consumeGlucose() {
    const triggered = this._glucosePressed || this.touch.glucoseQueued;
    this._glucosePressed = false;
    this.touch.glucoseQueued = false;
    return triggered;
  }

  queueTouchJump() {
    this.touch.jumpQueued = true;
  }

  queueTouchInteract() {
    this.touch.interactQueued = true;
  }

  queueTouchGlucose() {
    this.touch.glucoseQueued = true;
  }

  queueTouchCameraToggle() {
    this.touch.cameraModeQueued = true;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
