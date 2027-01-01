import type { Settings } from '../../shared/types';
import { moonLakeMask, moonLakeNoise, moonLakeShader, moonLakeVertices, moonLakeVertexShader } from './moon-lake';

export const SCENE_QUALITY = {
  low: { fps: 24, dpr: 1, pixels: 1_000_000 },
  balanced: { fps: 30, dpr: 1.25, pixels: 1_800_000 },
  high: { fps: 45, dpr: 1.5, pixels: 2_400_000 },
} as const;
export function sceneResolution(width: number, height: number, dpr: number, quality: Settings['backgroundQuality']) {
  const cap = SCENE_QUALITY[quality];
  const scale = Math.min(dpr, cap.dpr, Math.sqrt(cap.pixels / Math.max(1, width * height)));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const;
}
/** CSS background sizing/position, expressed as a normalized image rectangle. */
export function imageRectangle(width: number, height: number, imageWidth: number, imageHeight: number, fit: Settings['wallpaperFit'], x: number, y: number) {
  const ratio = fit === 'cover' ? Math.max(width / imageWidth, height / imageHeight) : Math.min(width / imageWidth, height / imageHeight);
  const w = fit === 'stretch' ? 1 : imageWidth * ratio / width;
  const h = fit === 'stretch' ? 1 : imageHeight * ratio / height;
  return [(1 - w) * x / 100, (1 - h) * y / 100, w, h] as const;
}
export function liveSceneEnabled(settings: Settings, reduced: boolean, hidden: boolean, covered: boolean) {
  return settings.wallpaper === 'builtin:moon-lake' && settings.backgroundStyle === 'image' && settings.backgroundAnimation !== 'off' && settings.backgroundMotionIntensity > 0 && !settings.reducedMotion && !reduced && !hidden && !covered;
}
/** Bit flags shared with the Moon Lake shader. */
export function sceneEffect(settings: Settings): 0 | 1 | 2 | 3 {
  if (!settings.particles || settings.wallpaper !== 'builtin:moon-lake') return 0;
  return ({ none: 0, stars: 1, petals: 2, auto: 3 } as const)[settings.backgroundEffect];
}

/** One application-owned controller. All scene resources/listeners are released on page exit. */
export class LiveBackground {
  readonly canvas = document.createElement('canvas');
  private petals = document.createElement('canvas');
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  private artwork: WebGLTexture | null = null;
  private noise: WebGLTexture | null = null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private settings: Settings | null = null;
  private source = '';
  private generation = 0;
  private imageSize: readonly [number, number] = [1, 1];
  private ready = false;
  private disposed = false;
  private lost = false;
  private frame = 0;
  private renderedAt = 0;
  private nextFrameAt = 0;
  private elapsed = 0;
  private drawn = 0;
  private pointer = [0, 0];
  private target = [0, 0];
  private media = matchMedia('(prefers-reduced-motion: reduce)');
  private observer: MutationObserver;
  constructor(private host: HTMLElement) {
    this.canvas.className = 'live-background';
    this.petals.className = 'home-petals';
    this.petals.setAttribute('aria-hidden', 'true');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.dataset.state = 'static';
    this.host.append(this.canvas);
    document.addEventListener('pointermove', this.onPointer, { passive: true });
    document.addEventListener('visibilitychange', this.sync);
    window.addEventListener('resize', this.resize);
    window.addEventListener('pagehide', this.dispose);
    this.media.addEventListener('change', this.sync);
    this.canvas.addEventListener('webglcontextlost', this.contextLost);
    this.canvas.addEventListener('webglcontextrestored', this.contextRestored);
    this.observer = new MutationObserver(this.sync);
    // Opening and the game-ready overlay cover the background; pause work behind them.
    this.observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    this.observer.observe(document.body, { childList: true });
  }
  private get isMoonLake() { return this.settings?.wallpaper === 'builtin:moon-lake'; }
  configure(settings: Settings, source: string) {
    if (this.disposed) return;
    this.settings = settings;
    if (!this.isMoonLake) {
      if (this.source) {
        ++this.generation;
        this.source = '';
        delete this.canvas.dataset.source;
        this.ready = false;
        this.releaseGL();
      }
    } else if (source !== this.source) {
      this.source = source;
      if (!this.lost && !this.gl) this.initialize();
      this.load(source);
    }
    this.resize();
    this.sync();
  }
  private initialize() {
    try {
      const gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
      if (!gl) return;
      this.gl = gl;
      const compile = (type: number, source: string) => {
        const shader = gl.createShader(type); if (!shader) throw Error('shader');
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); throw Error('shader compile'); }
        return shader;
      };
      const vertex = compile(gl.VERTEX_SHADER, moonLakeVertexShader);
      const fragment = compile(gl.FRAGMENT_SHADER, moonLakeShader);
      const program = gl.createProgram(); if (!program) throw Error('program');
      gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
      gl.deleteShader(vertex); gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); throw Error('shader link'); }
      this.program = program; gl.useProgram(program);
      this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, moonLakeVertices, gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position'); gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.uniforms.clear();
      for (const name of ['picture','imageRect','time','intensity','effect','pointer','petalOpacity']) this.uniforms.set(name, gl.getUniformLocation(program, name));
      gl.uniform1i(gl.getUniformLocation(program, 'artwork'), 2);
      gl.activeTexture(gl.TEXTURE1);
      this.noise = moonLakeNoise(gl);
      gl.uniform1i(gl.getUniformLocation(program, 'noiseMap'), 1);
      gl.activeTexture(gl.TEXTURE0);
    } catch { this.releaseGL(); }
  }
  private load(source: string) {
    const generation = ++this.generation;
    this.ready = false; this.canvas.hidden = true; this.sync();
    if (!this.gl || !this.program || this.lost) return;
    const image = new Image();
    image.onload = () => {
      if (this.disposed || generation !== this.generation || this.lost || !this.gl) return;
      const gl = this.gl;
      const pending: WebGLTexture[] = [];
      try {
        const mask = moonLakeMask();
        const allocate = (unit:number) => {
          const tex = gl.createTexture(); if (!tex) throw Error('texture');
          pending.push(tex);
          gl.activeTexture(unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          return tex;
        };
        const texture = allocate(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mask.width, mask.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(mask.data.buffer));
        const artwork = allocate(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        if (gl.getError() !== gl.NO_ERROR) throw Error('scene upload');
        if (this.texture) gl.deleteTexture(this.texture);
        if (this.artwork) gl.deleteTexture(this.artwork);
        this.texture = texture; this.artwork = artwork; pending.length = 0;
        gl.activeTexture(gl.TEXTURE0);
        this.imageSize = [image.width, image.height]; this.ready = true;
        this.canvas.dataset.source = source; this.resize(); this.sync();
      } catch { pending.forEach(tex=>gl.deleteTexture(tex)); gl.activeTexture(gl.TEXTURE0); this.ready = false; this.sync(); }
    };
    image.onerror = () => { if (generation === this.generation) { this.ready = false; this.sync(); } };
    image.src = source;
  }
  private covered() { return document.documentElement.classList.contains('opening-active') || document.documentElement.classList.contains('game-running') || !!document.querySelector('.launch-snake[open]'); }
  private sync = () => {
    const active = !!this.settings && this.ready && !this.lost && liveSceneEnabled(this.settings, this.media.matches, document.hidden, this.covered());
    if (!active) {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0; this.renderedAt = 0; this.nextFrameAt = 0;
      // CSS retains the original wallpaper even if a resize clears the frozen buffer.
      this.canvas.hidden = true;
      this.petals.remove();
      this.canvas.dataset.state = this.lost ? 'context-lost' : 'static';
      return;
    }
    if (this.canvas.hidden) this.draw();
    this.canvas.hidden = false; this.canvas.dataset.state = 'running';
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  };
  private resize = () => {
    if (!this.settings || !this.gl || this.disposed) return;
    const [w,h] = sceneResolution(this.host.clientWidth, this.host.clientHeight, devicePixelRatio, this.settings.backgroundQuality);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
  };
  private onPointer = (event: PointerEvent) => { this.target = [event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1]; };
  private tick = (now: number) => {
    this.frame = 0;
    if (!this.settings || this.canvas.hidden || !this.ready || !this.gl || !this.program) return;
    const interval = 1000 / SCENE_QUALITY[this.settings.backgroundQuality].fps;
    if (now >= this.nextFrameAt - .5) {
      // Preserve the fractional interval on e.g. a 60 Hz panel at 24 or 45 fps.
      // Drop missed frames entirely on a stall instead of rendering a burst.
      if (!this.nextFrameAt || now - this.nextFrameAt >= interval) this.nextFrameAt = now;
      this.nextFrameAt += interval;
      const delta = this.renderedAt ? Math.min(.1, (now - this.renderedAt) / 1000) : 0;
      this.elapsed += delta * this.settings.backgroundMotionSpeed; this.renderedAt = now;
      const follow = 1 - Math.exp(-delta * 5);
      for (let i=0;i<2;i++) this.pointer[i] += ((this.settings.parallax&&this.settings.backgroundAnimation === 'interactive' ? this.target[i] : 0) - this.pointer[i]) * follow;
      this.draw();
    }
    this.frame = requestAnimationFrame(this.tick);
  };
  private draw() {
    const gl = this.gl!, s = this.settings!;
    const uniform = (name: string) => this.uniforms.get(name)!;
    gl.useProgram(this.program); gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(uniform('picture'), 0);
    gl.uniform4fv(uniform('imageRect'), [...imageRectangle(this.host.clientWidth, this.host.clientHeight, ...this.imageSize, s.wallpaperFit, s.wallpaperPositionX, s.wallpaperPositionY)]);
    gl.uniform1f(uniform('time'), this.elapsed); gl.uniform1f(uniform('intensity'), s.backgroundMotionIntensity);
    const effect = sceneEffect(s);
    gl.uniform1f(uniform('effect'), effect); gl.uniform2f(uniform('pointer'), this.pointer[0], this.pointer[1]);
    const count = moonLakeVertices.length / 3;
    const home = document.querySelector<HTMLElement>('.home-page');
    // Match the UI fade, including a wake-up halfway through entering idle.
    const uiOpacity = home && (effect & 2) ? Number(getComputedStyle(document.getElementById('app')!).opacity) : 0;
    const intro = uiOpacity > 0 ? home?.querySelector<HTMLElement>('.home-intro') : null;
    if (intro && intro.clientWidth) {
      // Reuse the same petal vertices and clock. Copy just the title region
      // before painting the sky, so the transparent pixels reveal the text.
      if (this.petals.parentElement !== intro) intro.append(this.petals);
      const box = this.petals.getBoundingClientRect(), wall = this.host.getBoundingClientRect();
      const x = this.canvas.width / wall.width, y = this.canvas.height / wall.height;
      const w = Math.max(1,Math.round(box.width*x)), h = Math.max(1,Math.round(box.height*y));
      if (this.petals.width !== w) this.petals.width = w;
      if (this.petals.height !== h) this.petals.height = h;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uniform('petalOpacity'), 1);
      gl.drawArrays(gl.TRIANGLES, 6, count-6);
      const ctx = this.petals.getContext('2d')!;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(this.canvas,(box.left-wall.left)*x,(box.top-wall.top)*y,w,h,0,0,w,h);
    } else this.petals.remove();
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniform('petalOpacity'), 1-uiOpacity);
    gl.drawArrays(gl.TRIANGLES, 0, uiOpacity < 1 && (effect & 2) ? count : 6);
    this.canvas.dataset.frames = String(++this.drawn);
    this.canvas.dataset.pointer = this.pointer.join(',');
  }
  private contextLost = (event: Event) => {
    event.preventDefault(); this.lost = true; ++this.generation; this.ready = false;
    // Context loss invalidates every handle; deleting old handles after restoration contaminates its error state.
    this.gl = null; this.program = null; this.buffer = null; this.texture = null; this.artwork = null; this.noise = null; this.uniforms.clear();
    this.sync();
  };
  private contextRestored = () => { if (this.disposed) return; this.lost = false; if (this.isMoonLake) { this.initialize(); this.load(this.source); } };
  private releaseGL() {
    if (this.gl) { if(this.texture)this.gl.deleteTexture(this.texture);if(this.buffer)this.gl.deleteBuffer(this.buffer);if(this.program)this.gl.deleteProgram(this.program); }
    if (this.gl && this.noise) this.gl.deleteTexture(this.noise);
    if (this.gl && this.artwork) this.gl.deleteTexture(this.artwork);
    this.artwork = null; this.noise = null; this.texture = null; this.buffer = null; this.program = null; this.gl = null;
  }
  dispose = () => {
    this.disposed = true; ++this.generation;
    if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;
    document.removeEventListener('pointermove', this.onPointer); document.removeEventListener('visibilitychange', this.sync);
    window.removeEventListener('resize', this.resize); window.removeEventListener('pagehide', this.dispose);
    this.media.removeEventListener('change', this.sync); this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.contextLost); this.canvas.removeEventListener('webglcontextrestored', this.contextRestored);
    this.releaseGL(); this.canvas.remove(); this.petals.remove();
  };
}
let scene: LiveBackground | undefined;
export function applyLiveBackground(settings: Settings, source: string) {
  const host = document.querySelector<HTMLElement>('#wallpaper');
  if (!host) return;
  if (/\.gif$/i.test(source)) { scene?.dispose(); scene = undefined; return; }
  if (!scene) scene = new LiveBackground(host);
  scene.configure(settings, source);
}
