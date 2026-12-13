export type HeroTheme = 'day' | 'night';

export const HERO_THEME_KEY = 'mehmaan.landing.theme';
export const FRAME_COUNT = 122;
/** Portrait screens only ever show a slice of the 16:9 frame, so they get a native-resolution square crop. */
export const PORTRAIT_FRAMES_QUERY = '(max-aspect-ratio: 1/1)';

const LAST_FRAME = FRAME_COUNT - 1;
const TRANSITION_MS = 3400;
const MAX_STEP_MS = 50;
const PRELOAD_CONCURRENCY = 4;

export type FrameSet = '1280' | 'portrait';

const FRAME_SIZE: Record<FrameSet, [number, number]> = { '1280': [1280, 720], portrait: [720, 720] };

export function frameUrl(set: FrameSet, index: number) {
  return `/landing/hero/${set}/frame_${String(index + 1).padStart(4, '0')}.webp`;
}

/** Endpoints first, then coarse-to-fine, so an early toggle still plays the whole arc at a lower frame rate. */
function preloadOrder(first: number) {
  const order = [first, first === 0 ? LAST_FRAME : 0];
  const seen = new Set(order);
  for (let step = 64; step >= 1; step /= 2) {
    for (let index = 0; index <= LAST_FRAME; index += step) {
      if (!seen.has(index)) { seen.add(index); order.push(index); }
    }
  }
  return order;
}

/**
 * Plays the supplied day-to-night frames on a canvas. Progress is a continuous frame position driven by elapsed
 * time, so a toggle mid-transition reverses from the frame on screen. The canvas keeps the frames' intrinsic size
 * and is scaled by CSS object-fit, exactly like the poster image beneath it, so resizing or entering fullscreen
 * never redraws, repositions or restarts anything.
 */
export class HeroFrameSequence {
  private readonly images: (HTMLImageElement | undefined)[] = new Array(FRAME_COUNT);
  private readonly ready = new Uint8Array(FRAME_COUNT);
  private readonly context: CanvasRenderingContext2D | null;
  private readonly queue: number[];
  private progress: number;
  private target: number;
  private drawn = -1;
  private frameRequest = 0;
  private lastTime = 0;
  private loading = 0;
  private preloading = false;
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement,
    private readonly set: FrameSet,
    theme: HeroTheme,
  ) {
    [canvas.width, canvas.height] = FRAME_SIZE[set];
    this.context = canvas.getContext('2d');
    this.progress = this.target = theme === 'night' ? LAST_FRAME : 0;
    this.queue = preloadOrder(this.target);
    this.render();
  }

  /** Starts background loading of the remaining frames. Safe to call repeatedly. */
  preload() {
    if (this.preloading || this.disposed) return;
    this.preloading = true;
    this.pump();
  }

  show(theme: HeroTheme, animate: boolean) {
    this.target = theme === 'night' ? LAST_FRAME : 0;
    this.preload();
    if (!animate) {
      this.stop();
      this.progress = this.target;
      this.render();
      return;
    }
    if (!this.frameRequest && this.progress !== this.target) {
      this.lastTime = performance.now();
      this.frameRequest = requestAnimationFrame(this.step);
    }
  }

  dispose() {
    this.disposed = true;
    this.stop();
    for (const image of this.images) if (image) { image.onload = image.onerror = null; }
  }

  private stop() {
    if (this.frameRequest) cancelAnimationFrame(this.frameRequest);
    this.frameRequest = 0;
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(Math.max(now - this.lastTime, 0), MAX_STEP_MS);
    this.lastTime = now;
    const distance = this.target - this.progress;
    const travel = elapsed * LAST_FRAME / TRANSITION_MS;
    this.progress = Math.abs(distance) <= travel ? this.target : this.progress + Math.sign(distance) * travel;
    this.render();
    this.frameRequest = this.progress === this.target ? 0 : requestAnimationFrame(this.step);
  };

  private render() {
    this.host.style.setProperty('--night', (this.progress / LAST_FRAME).toFixed(4));
    this.draw(Math.round(this.progress));
  }

  private draw(wanted: number) {
    if (!this.ready[wanted]) this.load(wanted);
    const index = this.nearestReady(wanted);
    if (index < 0 || !this.context) {
      // Nothing decoded yet: leave the poster image visible underneath.
      this.canvas.dataset.ready = 'false';
      this.drawn = -1;
      return;
    }
    if (index !== this.drawn) {
      this.context.drawImage(this.images[index]!, 0, 0, this.canvas.width, this.canvas.height);
      this.drawn = index;
    }
    this.canvas.dataset.ready = 'true';
  }

  private nearestReady(wanted: number) {
    for (let offset = 0; offset <= LAST_FRAME; offset++) {
      if (wanted - offset >= 0 && this.ready[wanted - offset]) return wanted - offset;
      if (wanted + offset <= LAST_FRAME && this.ready[wanted + offset]) return wanted + offset;
    }
    return -1;
  }

  private pump() {
    while (this.preloading && !this.disposed && this.loading < PRELOAD_CONCURRENCY && this.queue.length) {
      const index = this.queue.shift()!;
      if (this.images[index]) continue;
      this.loading++;
      this.load(index, () => { this.loading--; this.pump(); });
    }
  }

  private load(index: number, settled?: () => void) {
    if (this.images[index] || this.disposed) { settled?.(); return; }
    const image = new Image();
    image.decoding = 'async';
    this.images[index] = image;
    image.onload = () => {
      // decode() keeps the bitmap warm so drawing it during playback does not stall a frame.
      image.decode().catch(() => undefined).then(() => {
        if (this.disposed) return;
        this.ready[index] = 1;
        settled?.();
        if (!this.frameRequest) this.draw(Math.round(this.progress));
      });
    };
    image.onerror = () => settled?.();
    image.src = frameUrl(this.set, index);
  }
}
