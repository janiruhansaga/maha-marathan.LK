export class TouchControls {
  constructor(container, inputManager, i18n) {
    this.container = container;
    this.input = inputManager;
    this.i18n = i18n;
    this.activeTouchId = null;
    this.visible = false;

    this.root = document.createElement('div');
    this.root.className = 'touch-controls hidden';
    this.root.innerHTML = `
      <div class="joystick-zone" id="tc-joystick-zone" aria-label="Movement Joystick">
        <div class="joystick-base" id="tc-joystick-base">
          <div class="joystick-knob" id="tc-joystick-knob"></div>
        </div>
      </div>

      <div class="touch-actions-cluster">
        <div class="touch-utility-row">
          <button type="button" class="touch-btn touch-mini hidden" id="tc-interact-btn">
            <span class="touch-btn-icon" id="tc-interact-icon">💧</span>
            <span class="touch-btn-label" id="tc-interact-label">WATER</span>
          </button>
          <button type="button" class="touch-btn touch-mini touch-glucose-btn" id="tc-glucose-btn">
            <span class="touch-btn-icon">⚡</span>
            <span class="touch-btn-label" id="tc-glucose-label">0/2</span>
          </button>
          <button type="button" class="touch-btn touch-mini" id="tc-cam-btn">
            <span class="touch-btn-icon">👁</span>
            <span class="touch-btn-label" data-i18n="btnCam">CAM</span>
          </button>
        </div>

        <div class="touch-actions">
          <button type="button" class="touch-btn touch-sprint" id="tc-sprint-btn">
            <span class="touch-btn-icon">⚡</span>
            <span class="touch-btn-label" data-i18n="btnSprint">SPRINT</span>
          </button>
          <button type="button" class="touch-btn touch-jump" id="tc-jump-btn">
            <span class="touch-btn-icon">▲</span>
            <span class="touch-btn-label" data-i18n="btnJump">JUMP</span>
          </button>
        </div>
      </div>
    `;
    this.container.appendChild(this.root);

    this.joyZone = this.root.querySelector('#tc-joystick-zone');
    this.joyBase = this.root.querySelector('#tc-joystick-base');
    this.joyKnob = this.root.querySelector('#tc-joystick-knob');
    this.sprintBtn = this.root.querySelector('#tc-sprint-btn');
    this.jumpBtn = this.root.querySelector('#tc-jump-btn');
    this.interactBtn = this.root.querySelector('#tc-interact-btn');
    this.interactIcon = this.root.querySelector('#tc-interact-icon');
    this.interactLabel = this.root.querySelector('#tc-interact-label');
    this.glucoseBtn = this.root.querySelector('#tc-glucose-btn');
    this.glucoseLabel = this.root.querySelector('#tc-glucose-label');
    this.camBtn = this.root.querySelector('#tc-cam-btn');

    this._bindEvents();
    this.updateLabels();
  }

  _bindEvents() {
    const maxRadius = 46;

    const updateStick = (clientX, clientY) => {
      const rect = this.joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.input.touch.steer = dx / maxRadius;
      this.input.touch.forward = Math.max(-0.5, -dy / maxRadius);
    };

    const resetStick = () => {
      this.activeTouchId = null;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      this.input.touch.steer = 0;
      this.input.touch.forward = 0;
    };

    this.joyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.activeTouchId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    this.joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activeTouchId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    this.joyZone.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.activeTouchId) return;
      resetStick();
    });
    this.joyZone.addEventListener('pointercancel', resetStick);

    // Sprint (hold)
    const startSprint = (e) => {
      e.preventDefault();
      this.input.touch.sprint = true;
      this.sprintBtn.classList.add('active');
    };
    const endSprint = (e) => {
      e.preventDefault();
      this.input.touch.sprint = false;
      this.sprintBtn.classList.remove('active');
    };
    this.sprintBtn.addEventListener('pointerdown', startSprint);
    this.sprintBtn.addEventListener('pointerup', endSprint);
    this.sprintBtn.addEventListener('pointercancel', endSprint);
    this.sprintBtn.addEventListener('pointerleave', endSprint);

    // Jump (tap)
    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.queueTouchJump();
      this.jumpBtn.classList.add('active');
      setTimeout(() => this.jumpBtn.classList.remove('active'), 160);
    });

    // Water / Glucose Station Interact (tap)
    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.queueTouchInteract();
    });

    // Consume Glucose (tap)
    this.glucoseBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.queueTouchGlucose();
    });

    // Camera 1st/3rd Person Toggle (tap)
    this.camBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.queueTouchCameraToggle();
    });
  }

  updateContext(promptType, glucoseUses) {
    if (promptType === 'water') {
      this.interactBtn.classList.remove('hidden');
      this.interactIcon.textContent = '💧';
      this.interactLabel.textContent = this.i18n.t('btnWater');
    } else if (promptType === 'glucose') {
      this.interactBtn.classList.remove('hidden');
      this.interactIcon.textContent = '⚡';
      this.interactLabel.textContent = this.i18n.t('btnPickup');
    } else {
      this.interactBtn.classList.add('hidden');
    }

    this.glucoseLabel.textContent = `${glucoseUses}/2`;
    this.glucoseBtn.classList.toggle('ready', glucoseUses > 0);
    this.glucoseBtn.classList.toggle('empty', glucoseUses <= 0);
  }

  updateLabels() {
    this.root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = this.i18n.t(el.dataset.i18n);
    });
  }

  setVisible(show) {
    this.visible = show;
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
    this.root.classList.toggle('hidden', !(show && isTouchDevice));
  }

  dispose() {
    this.root.remove();
  }
}
