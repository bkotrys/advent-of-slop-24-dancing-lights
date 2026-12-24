/** All there is over the picture: the sound. This is a game about music, so it waits until the music can be heard. */
export class Hud {
  /** Called inside a press, when the player wants the sound on or off. */
  onSound: (on: boolean) => void = () => {};
  private readonly button = document.createElement('button'); private readonly gate = document.createElement('button');
  private quiet = false; private running = false; private since = performance.now(); private asked = 0; private deaf = false; private shown = false;
  constructor(place: HTMLElement) {
    const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="waves" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>';
    this.button.className = 'sound'; this.button.type = 'button'; this.button.innerHTML = icon; this.button.title = 'Mute (M)'; this.button.setAttribute('aria-label', 'Mute (M)');
    this.button.addEventListener('click', () => { this.button.blur(); this.off(); });
    this.gate.className = 'gate'; this.gate.type = 'button'; this.gate.hidden = true;
    const words = matchMedia('(pointer: coarse)').matches ? 'Tap to turn on the music' : 'Click to turn on the music';
    this.gate.innerHTML = `<span class="ring">${icon}</span><span class="words">${words}</span>`;
    this.gate.addEventListener('click', () => this.turnOn());
    addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.shown) { if (!['Tab', 'Shift', 'Escape', 'CapsLock'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); this.turnOn(); } } else if (e.code === 'KeyM') this.off();
    }, true);
    place.append(this.button, this.gate);
  }
  /** May the game go on? */
  get open(): boolean { return !this.quiet && (this.running || this.deaf); }
  /** `running`: whether the browser lets the page be heard. It may do so by itself in the first moments. */
  tell(running: boolean): void {
    const now = performance.now(); if (running !== this.running) { this.running = running; this.since = now; }
    // A machine that has no way to play a sound is not locked out.
    if (running) { this.asked = 0; this.deaf = false; } else if (this.asked && now - this.asked > 2500) this.deaf = true;
    const show = !this.open && !document.hidden && (this.quiet || now - this.since > 450);
    if (show !== this.shown) { this.shown = show; this.gate.hidden = !show; this.button.hidden = show; if (show) this.gate.focus({ preventScroll: true }); else this.gate.blur(); }
  }
  private turnOn(): void { this.quiet = false; if (!this.asked) this.asked = performance.now(); this.onSound(true); }
  private off(): void { this.quiet = true; this.onSound(false); }
}
