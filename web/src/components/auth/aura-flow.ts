import { createGovernor } from '../../lib/aura-quality';
import { AURA_FRAGMENT, AURA_VERTEX } from './aura-shader';

export type FlowHandle = {
  /** 0 for the sign-in composition, 1 for the sign-up one: the stream eases from one to the other. */
  setView(view: 0 | 1): void;
  destroy(): void;
};

type Options = {
  /** `animate`: the light moves. `still`: one frame (reduced motion, saved data, a slow device). */
  mode: 'animate' | 'still';
  /** Skip the governor: the light keeps moving whatever the speed (`localStorage.humely_aura = 'always'`, support and tests). */
  force?: boolean;
  /** WebGL is missing or was lost: the caller falls back on the CSS backdrop. */
  onFail: () => void;
  /** The first frame is on the canvas. */
  onReady?: () => void;
  /** The governor stopped the animation: the picture stays where it is. */
  onStill?: () => void;
};

/** A frame of the shader at this time looks good on its own: the still image for people who ask for less motion. */
const STILL_TIME = 26;
const MAX_PIXELS = 1_000_000;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
  return shader;
}

/**
 * Starts the flow on `canvas`. Cheap on purpose: the canvas is drawn at a fraction of the screen's resolution (the picture is soft, so nobody sees it) and
 * stretched by the browser; the loop sleeps while the tab is hidden; a governor (lib/aura-quality.ts) lowers the resolution, then stops, if frames are slow;
 * the pointer only nudges the stream (eased), and a change of theme eases rather than jumps. Returns null when WebGL is not available.
 */
export function startAuraFlow(canvas: HTMLCanvasElement, options: Options): FlowHandle | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, AURA_VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, AURA_FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // One triangle that covers the screen.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(program, 'uRes');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const uMouse = gl.getUniformLocation(program, 'uMouse');
  const uView = gl.getUniformLocation(program, 'uView');
  const uDark = gl.getUniformLocation(program, 'uDark');

  const governor = createGovernor();
  const root = document.documentElement;
  const isDark = () => root.dataset.theme === 'dark';
  let animate = options.mode === 'animate';
  let time = STILL_TIME;
  let view = 0; let viewTarget = 0;
  let dark = isDark() ? 1 : 0; let darkTarget = dark;
  let mouse = { x: 0.5, y: 0.5 }; let mouseTarget = { x: 0.5, y: 0.5 };
  let raf = 0; let last = 0; let started = 0; let ready = false; let destroyed = false;
  let width = 0; let height = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let scale = governor.scale * dpr;
    const cssW = Math.max(1, canvas.clientWidth); const cssH = Math.max(1, canvas.clientHeight);
    scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (cssW * cssH)));
    const w = Math.max(2, Math.round(cssW * scale)); const h = Math.max(2, Math.round(cssH * scale));
    if (w === width && h === height) return;
    width = w; height = h; canvas.width = w; canvas.height = h;
    gl!.viewport(0, 0, w, h);
  }

  function draw() {
    gl!.uniform2f(uRes, width, height);
    gl!.uniform1f(uTime, time);
    gl!.uniform2f(uMouse, mouse.x, mouse.y);
    gl!.uniform1f(uView, view);
    gl!.uniform1f(uDark, dark);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (!ready) { ready = true; options.onReady?.(); }
  }

  /** Eased values still moving: in still mode the loop only runs until they have settled. */
  const settling = () => Math.abs(view - viewTarget) > 0.002 || Math.abs(dark - darkTarget) > 0.002 || Math.abs(mouse.x - mouseTarget.x) > 0.002 || Math.abs(mouse.y - mouseTarget.y) > 0.002;

  function frame(now: number) {
    raf = 0;
    if (destroyed) return;
    if (!started) started = now;
    const delta = last ? now - last : 16.7;
    last = now;
    const dt = Math.min(delta, 100) / 1000;
    if (animate) time += dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    view += (viewTarget - view) * ease(1.4);
    dark += (darkTarget - dark) * ease(4);
    mouse = { x: mouse.x + (mouseTarget.x - mouse.x) * ease(2.2), y: mouse.y + (mouseTarget.y - mouse.y) * ease(2.2) };
    resize();
    draw();

    if (animate && !options.force) {
      const verdict = governor.push(delta, now - started);
      if (verdict.action === 'downscale') resize();
      else if (verdict.action === 'stop') { animate = false; options.onStill?.(); }
    }
    if (animate || settling()) schedule();
  }
  function schedule() { if (!raf && !destroyed && !document.hidden) raf = requestAnimationFrame(frame); }

  const onVisibility = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; } else { last = 0; schedule(); } };
  const onPointer = (event: PointerEvent) => { if (event.pointerType === 'touch') return; mouseTarget = { x: event.clientX / Math.max(1, window.innerWidth), y: 1 - event.clientY / Math.max(1, window.innerHeight) }; schedule(); };
  const resizeObserver = new ResizeObserver(() => { resize(); schedule(); if (!animate) { draw(); } });
  const themeObserver = new MutationObserver(() => { darkTarget = isDark() ? 1 : 0; schedule(); });
  const onLost = (event: Event) => { event.preventDefault(); destroy(); options.onFail(); };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pointermove', onPointer, { passive: true });
  canvas.addEventListener('webglcontextlost', onLost);
  resizeObserver.observe(canvas);
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  resize();
  draw(); // the first image at once, still or not
  if (animate || settling()) schedule();

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pointermove', onPointer);
    canvas.removeEventListener('webglcontextlost', onLost);
    resizeObserver.disconnect();
    themeObserver.disconnect();
    gl!.deleteProgram(program); gl!.deleteShader(vertex); gl!.deleteShader(fragment); gl!.deleteBuffer(buffer);
  }

  return {
    setView(next) { viewTarget = next; schedule(); },
    destroy,
  };
}
