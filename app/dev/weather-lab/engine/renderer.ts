// renderer.ts — a thin, framework-agnostic WebGL object. It owns the GL context,
// the compiled program, the fullscreen-triangle buffer and uniform binding. It does
// NOT own the animation loop or React lifecycle — that lives in WeatherSky.tsx, so
// pausing, offscreen detection, reduced-motion and transition timing stay in one
// place. `create` returns null when WebGL is unavailable or the program fails to
// compile, so the caller can fall back to a static sky.

import { VERT, FRAG } from "./glsl";
import type { WeatherLook } from "../types";

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    // Surfacing the log is the only way to debug a shader in dev.
    console.error("[weather-lab] shader compile failed:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export class SkyRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private buffer: WebGLBuffer;
  private aPos: number;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private disposed = false;
  private dpr = 1;
  private quality = 1;

  static create(canvas: HTMLCanvasElement): SkyRenderer | null {
    const opts: WebGLContextAttributes = {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    };
    const gl = (canvas.getContext("webgl", opts) ||
      canvas.getContext("experimental-webgl", opts)) as WebGLRenderingContext | null;
    if (!gl) return null;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    // The shaders are owned by the program after link; flag for deletion.
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("[weather-lab] program link failed:", gl.getProgramInfoLog(program));
      return null;
    }
    return new SkyRenderer(gl, program);
  }

  private constructor(gl: WebGLRenderingContext, program: WebGLProgram) {
    this.gl = gl;
    this.program = program;
    this.aPos = gl.getAttribLocation(program, "aPos");
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("buffer");
    this.buffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    // one big triangle covering clip space
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.useProgram(program);
    for (const name of [
      "uRes", "uTime", "uIntensity", "uSunPos", "uSunI", "uIsMoon", "uSunColor",
      "uSkyTop", "uSkyHorizon", "uSkyHaze", "uCloud", "uCloudDark", "uRain",
      "uSnow", "uFog", "uStorm", "uStars", "uWind",
    ]) {
      this.u[name] = gl.getUniformLocation(program, name);
    }
  }

  // Size the drawing buffer to the container, capped by DPR + a quality scale so a
  // retina panel never renders at punishing resolution. Returns the device pixels.
  resize(cssW: number, cssH: number, dpr: number, quality: number) {
    if (this.disposed) return;
    this.dpr = dpr;
    this.quality = quality;
    const scale = dpr * quality;
    const w = Math.max(1, Math.floor(cssW * scale));
    const h = Math.max(1, Math.floor(cssH * scale));
    const canvas = this.gl.canvas as HTMLCanvasElement;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  draw(timeSec: number, look: WeatherLook, intensity: number) {
    if (this.disposed) return;
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(this.aPos);
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(this.u.uRes, canvas.width, canvas.height);
    gl.uniform1f(this.u.uTime, timeSec);
    gl.uniform1f(this.u.uIntensity, intensity);
    gl.uniform2f(this.u.uSunPos, look.sunPos[0], look.sunPos[1]);
    gl.uniform1f(this.u.uSunI, look.sunIntensity);
    gl.uniform1f(this.u.uIsMoon, look.isMoon);
    gl.uniform3f(this.u.uSunColor, look.sunColor[0], look.sunColor[1], look.sunColor[2]);
    gl.uniform3f(this.u.uSkyTop, look.skyTop[0], look.skyTop[1], look.skyTop[2]);
    gl.uniform3f(this.u.uSkyHorizon, look.skyHorizon[0], look.skyHorizon[1], look.skyHorizon[2]);
    gl.uniform3f(this.u.uSkyHaze, look.skyHaze[0], look.skyHaze[1], look.skyHaze[2]);
    gl.uniform1f(this.u.uCloud, look.cloud);
    gl.uniform1f(this.u.uCloudDark, look.cloudDark);
    gl.uniform1f(this.u.uRain, look.rain);
    gl.uniform1f(this.u.uSnow, look.snow);
    gl.uniform1f(this.u.uFog, look.fog);
    gl.uniform1f(this.u.uStorm, look.storm);
    gl.uniform1f(this.u.uStars, look.stars);
    gl.uniform1f(this.u.uWind, look.wind);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    try {
      // Free GPU resources. We deliberately do NOT call WEBGL_lose_context here:
      // a canvas caches ONE context, and force-losing it breaks the very next
      // getContext on the same canvas (e.g. React Strict Mode's mount→dispose→
      // remount), dropping us to the fallback. Contexts are released by GC when the
      // canvas unmounts, so they do not accumulate.
      gl.deleteBuffer(this.buffer);
      gl.deleteProgram(this.program);
    } catch {
      /* context may already be gone */
    }
  }
}
