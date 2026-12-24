/** All there is over the picture: the sound. */
export class Hud {
  onMute: (quiet: boolean) => void = () => {};
  private readonly button = document.createElement('button'); private readonly hint = document.createElement('span');
  private quiet = false; private blocked = false;
  constructor(place: HTMLElement) {
    this.button.className = 'sound'; this.button.type = 'button';
    this.button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="waves" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/></svg>';
    // The sound may already be on by the time the press ends: what counts is how it was when it began.
    let was = false;
    this.button.addEventListener('pointerdown', () => { was = this.blocked; });
    this.button.addEventListener('click', () => { if (was) { was = false; this.onMute(this.quiet); } else this.toggle(); this.button.blur(); });
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey) this.toggle(); });
    this.hint.className = 'hint'; this.hint.setAttribute('role', 'status');
    place.append(this.button, this.hint); this.show();
  }
  /** The browser keeps the page silent until it is touched. */
  silent(blocked: boolean): void { if (blocked !== this.blocked) { this.blocked = blocked; this.show(); } }
  private toggle(): void { if (!this.blocked) this.quiet = !this.quiet; this.onMute(this.quiet); this.show(); }
  private show(): void {
    const off = this.quiet || this.blocked, name = off ? 'Turn the sound on (M)' : 'Mute (M)';
    this.button.setAttribute('aria-pressed', String(off)); this.button.title = name; this.button.setAttribute('aria-label', name);
    this.hint.textContent = !off ? '' : this.quiet ? 'Sound is off' : matchMedia('(pointer: coarse)').matches ? 'Tap for music' : 'Click for music';
  }
}
