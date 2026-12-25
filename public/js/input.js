// Keyboard, gamepad and on-screen touch buttons, merged into one set of driving controls.
// The UI writes ctx.input.touch = { steer -1..1, throttle 0..1, brake 0..1, handbrake, nitro }.
import { clamp, damp, lerp, smooth } from './core.js';

const CONTROLS = {
  KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyB: 'back',
};
const SCROLLING = /^(Arrow|Space)/;
const FORM = 'input, select, textarea, [contenteditable]';
/** True when the focused control needs this key itself. */
function takes(t, code) {
  const el = t.closest?.(FORM); if (!el) return false;
  if (el.type === 'radio') return SCROLLING.test(code);
  if (el.type === 'range') return /^(Arrow|Page|Home|End)/.test(code);
  return code !== 'Escape' || el.matches('select');
}
// Standard gamepad mapping: button index → key it stands for.
const PAD_KEYS = { 3: 'KeyC', 8: 'Backspace', 9: 'Escape', 11: 'KeyV', 12: 'KeyL', 13: 'KeyT', 14: 'KeyY', 15: 'KeyR' };

const SHOULDERS = [[4, 'ArrowLeft'], [5, 'ArrowRight']];

export function create(ctx) {
  const { bus } = ctx;
  const held = new Set(), padWas = [], shoulder = [];
  const input = {
    steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, lookBack: false,
    look: { x: 0, y: 0 },            // stick droit : regard en conduite, garage et photo (cameras.js ; clavier : KeyQ et KeyE, soit A et E en français)
    held, touch: null, rumble, update,
  };
  const on = (name) => { for (const code of held) if (CONTROLS[code] === name) return 1; return 0; };

  function press(code) {
    if (ctx.game.state === 'drive') {
      if (CONTROLS[code]) return;
      if (code === 'KeyC') return ctx.cameras?.next?.();
      if (code === 'KeyH') return bus.emit('horn');
      if (code === 'KeyL') ctx.player.toggleLights?.();          // traffic also reacts to the flash, so the key goes on
      if (code === 'Enter' || code === 'Backspace') return ctx.player.reset?.();
    }
    bus.emit('key', { code });
  }

  addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || takes(t, e.code)) return;
    const moving = ctx.game.state === 'drive' || ctx.game.state === 'photo';
    if (moving && SCROLLING.test(e.code)) e.preventDefault();
    // In a replay Enter and Space are game keys, and a key that stays down must not click a button that gets the focus meanwhile.
    if ((e.code === 'Enter' || e.code === 'Space') && (e.repeat || ctx.game.state === 'replay')) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    press(e.code);
  });
  addEventListener('keyup', (e) => {
    // A focused button would be clicked by the space bar on release.
    if (e.code === 'Space' && ctx.game.state === 'drive' && !e.target.closest?.(FORM)) e.preventDefault();
    held.delete(e.code);
  });
  addEventListener('blur', () => held.clear());
  bus.on('state', ({ state }) => { if (state === 'drive') document.activeElement?.blur?.(); else Object.assign(input, { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false, lookBack: false }); });

  // ---------- gamepad in menus: the d-pad moves the focus, A uses the control ----------
  function screen() {
    const shot = document.querySelector('#ui .shot:not([hidden])'), state = ctx.game.state;
    return shot || document.querySelector(state === 'garage' ? '#ui .garage' : state === 'photo' ? '#ui .photo' : state === 'replay' ? '#ui .replay' : '#ui .menu');
  }
  const focused = () => { const el = document.activeElement; return screen()?.contains(el) && el.matches('button, input, select, a') ? el : null; };
  const changed = (el) => { for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); };
  function moveFocus(dx, dy) {
    document.body.classList.remove('bare');                          // photo mode with hidden controls: show them again
    const now = focused(), list = [...(screen()?.querySelectorAll('button, input, select, a') || [])].filter((el) => !el.disabled && el.checkVisibility({ visibilityProperty: true }));
    if (now?.type === 'range' && dx) { now.value = +now.value + dx * (now.max - now.min) / 20; return changed(now); }
    const a = now?.getBoundingClientRect();
    let best = now ? null : list.find((el) => el.matches('.primary')) || list[0], near = Infinity;
    if (now) for (const el of list) {
      if (el === now) continue;
      const b = el.getBoundingClientRect();
      // Gap between the edges in the pressed direction, and how far the control lies to the side of it.
      const ahead = dx ? dx * (b.x + b.width / 2 - a.x - a.width / 2) : dy * (b.y + b.height / 2 - a.y - a.height / 2);
      const gap = Math.max(0, dx > 0 ? b.left - a.right : dx < 0 ? a.left - b.right : dy > 0 ? b.top - a.bottom : a.top - b.bottom);
      const aside = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const off = dx ? Math.abs(b.y + b.height / 2 - a.y - a.height / 2) : Math.abs(b.x + b.width / 2 - a.x - a.width / 2);
      const cost = gap + aside * 3 + off * 0.2;
      if (ahead > 4 && cost < near) { near = cost; best = el; }
    }
    best?.focus({ focusVisible: true }); best?.scrollIntoView({ block: 'nearest' });
  }
  function confirm() {
    const el = focused(), bar = ctx.game.state === 'photo' || ctx.game.state === 'replay';
    if (el?.matches('select')) { el.selectedIndex = (el.selectedIndex + 1) % el.length; changed(el); }
    else if (el && (bar || el.type === 'radio')) el.click();
    else if (el?.type !== 'range') bus.emit('key', { code: 'Enter' });   // ui.js clicks the focused button of a menu
  }

  let padOff = false;                                                // certains cadres interdisent l'accès aux manettes
  function pad() {
    if (padOff) return null;
    try { for (const g of navigator.getGamepads?.() || []) if (g?.connected && (g.mapping === 'standard' || (g.buttons.length >= 16 && g.axes.length >= 4))) return g; } catch { padOff = true; }
    return null;
  }
  addEventListener('gamepadconnected', () => { document.body.classList.add('manette'); for (const l of document.querySelectorAll('.v-touches')) l.prepend(l.querySelector('.pad')); bus.emit('toast', { text: 'Manette connectée', sub: 'Touches dans le menu', kind: 'good' }); });
  addEventListener('gamepaddisconnected', () => { if (pad()) return; document.body.classList.remove('manette'); ctx.game.pause(); });
  function rumble(strength, ms = 220) {
    pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strength, 0, 1), weakMagnitude: clamp(strength * 0.6, 0, 1) })?.catch?.(() => {});
  }
  bus.on('crash', ({ force }) => rumble(0.3 + force * 0.7, 180 + force * 300));
  bus.on('scrape', () => rumble(0.25, 90));

  const stick = (v) => { const a = Math.abs(v); return a < 0.1 ? 0 : Math.sign(v) * ((a - 0.1) / 0.9) ** 1.5; };

  function update(dt) {
    const g = pad(), t = input.touch;
    if (g) {
      for (const i in PAD_KEYS) {
        const down = !!g.buttons[i]?.pressed;
        if (down && !padWas[i]) { if (i >= 12 && ctx.game.state !== 'drive') moveFocus((i === '15') - (i === '14'), (i === '13') - (i === '12')); else press(PAD_KEYS[i]); }
        padWas[i] = down;
      }
      const go = !!g.buttons[0]?.pressed;                            // A confirms in menus; while driving it is the nitro
      if (go && !padWas[0] && ctx.game.state !== 'drive') confirm();
      const horn = !!g.buttons[10]?.pressed;
      if (horn && !padWas[10] && ctx.game.state === 'drive') bus.emit('horn');
      padWas[0] = go; padWas[10] = horn;
      // Au garage, les gâchettes hautes passent d'une voiture à l'autre.
      if (ctx.game.state === 'garage') for (const [i, code] of SHOULDERS) { const down = !!g.buttons[i]?.pressed; if (down && !shoulder[i]) bus.emit('key', { code }); shoulder[i] = down; }
      const no = !!g.buttons[1]?.pressed; if (no && !shoulder[1] && ['garage', 'photo', 'pause', 'replay'].includes(ctx.game.state)) bus.emit('key', { code: 'Escape' }); shoulder[1] = no;
      input.look.x = stick(g.axes[2] || 0); input.look.y = stick(g.axes[3] || 0);
    } else input.look.x = input.look.y = 0;
    if (ctx.game.state !== 'drive') return;

    // Keys and touch buttons are on or off: turn them into a steering movement that is slower at speed, and faster back to the middle.
    const v = Math.abs(ctx.player?.speed || 0);
    const analog = g ? stick(g.axes[0] || 0) : 0;
    const digital = clamp(on('right') - on('left') + (t?.steer || 0), -1, 1);
    if (analog && !digital) input.steer = damp(input.steer, analog, 18, dt);
    else {
      // At speed a tap stays small and exact; only a key that is held goes on to full lock.
      const fast = smooth(8, 70, v), returning = digital === 0 || digital * input.steer < 0;
      const rate = lerp(6.5, 2.5, fast) * (returning ? 2.2 : 1 - 0.6 * fast * smooth(0.3, 0.6, Math.abs(input.steer)));
      const step = rate * dt;
      input.steer += clamp(digital - input.steer, -step, step);
    }
    const gas = Math.max(on('gas'), t?.throttle || 0, g?.buttons[7]?.value || 0), brake = Math.max(on('brake'), t?.brake || 0, g?.buttons[6]?.value || 0);
    input.throttle += clamp(gas - input.throttle, -9 * dt, 7 * dt);
    input.brake += clamp(brake - input.brake, -12 * dt, 9 * dt);
    input.handbrake = !!(on('handbrake') || t?.handbrake || g?.buttons[1]?.pressed || g?.buttons[2]?.pressed);
    input.nitro = !!(on('nitro') || t?.nitro || g?.buttons[0]?.pressed || g?.buttons[5]?.pressed);
    input.lookBack = !!(on('back') || t?.lookBack || g?.buttons[4]?.pressed);
  }
  return input;
}
