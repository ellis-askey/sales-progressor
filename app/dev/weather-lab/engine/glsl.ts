// glsl.ts — the master atmospheric shader (GLSL ES 1.00, so plain WebGL1 runs it
// everywhere). ONE fragment program renders every condition; the look is entirely
// in the uniform vector, so a cross-condition / time-of-day transition is just a
// lerp of uniforms on the CPU (see looks.ts). All procedural — no textures, no
// network assets.

// Fullscreen triangle — three verts cover the viewport, no index buffer.
export const VERT = /* glsl */ `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FRAG = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform vec2  uRes;
uniform float uTime;
uniform float uIntensity;

uniform vec2  uSunPos;     // light disc position, UV space
uniform float uSunI;       // disc + glare strength
uniform float uIsMoon;     // 1 = moon, 0 = sun
uniform vec3  uSunColor;

uniform vec3  uSkyTop;
uniform vec3  uSkyHorizon;
uniform vec3  uSkyHaze;

uniform float uCloud;
uniform float uCloudDark;
uniform float uRain;
uniform float uSnow;
uniform float uFog;
uniform float uStorm;
uniform float uStars;
uniform float uWind;

// ── hash / value noise / fbm ──────────────────────────────────────────────────
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(11.1, 7.3);
    a *= 0.5;
  }
  return s;
}

// Domain-warped cloud density field, parallax-driven by time + wind.
float clouds(vec2 uv, float t, float scale, float speed) {
  vec2 drift = vec2(t * speed * (0.6 + uWind), t * speed * 0.12);
  vec2 q = uv * scale + drift;
  vec2 warp = vec2(fbm(q * 0.5 + 1.7), fbm(q * 0.5 + 8.3));
  return fbm(q + warp * 1.1);
}

// ── precipitation ─────────────────────────────────────────────────────────────
float rainLayer(vec2 uv, float t, float scale, float speed, float slant) {
  vec2 p = uv;
  p.x += p.y * slant;
  p *= vec2(scale, scale * 0.12);
  p.y -= t * speed;
  vec2 id = floor(p);
  float lane = hash21(vec2(id.x, 3.1));
  p.y -= lane * 9.0;
  id = floor(p);
  vec2 f = fract(p);
  float present = step(0.55, hash21(id + 0.37));
  float streak = smoothstep(0.5, 0.46, abs(f.x - 0.5)) * smoothstep(0.0, 0.25, f.y) * smoothstep(1.0, 0.45, f.y);
  return streak * present;
}

float snowLayer(vec2 uv, float t, float scale, float speed, float sway) {
  vec2 p = uv * scale;
  p.y -= t * speed;
  p.x += sin(p.y * 1.4 + t * 0.8) * sway;
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 off = (vec2(hash21(id), hash21(id + 3.7)) - 0.5) * 0.7;
  float d = length(f - off);
  float present = step(0.42, hash21(id + 7.7));
  return smoothstep(0.16, 0.03, d) * present;
}

// Lightning envelope — a few windows carry a double flash.
float strikeEnv(float t, out float seg) {
  seg = floor(t * 0.45);
  float r = hash21(vec2(seg, 3.3));
  float active = step(0.62, r);
  float lt = fract(t * 0.45);
  float env = exp(-lt * 17.0) + 0.55 * exp(-abs(lt - 0.11) * 24.0);
  return active * env;
}

void main() {
  vec2 uv = vUv;
  vec2 asp = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float t = uTime;
  float intens = 0.55 + uIntensity * 0.45;

  // ── sky gradient + scattering ─────────────────────────────────────────────
  float h = clamp(uv.y, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.62));

  vec2 toSun = (uv - uSunPos) * asp;
  float sunDist = length(toSun);
  float aboveHorizon = smoothstep(-0.08, 0.06, uSunPos.y);

  // ambient LIGHT LEVEL (not position): low at night even though the moon is above
  // the horizon, so clouds/fog/snow read dark after dusk.
  float day = clamp(uSunI, 0.0, 1.0);
  // tight atmospheric glow banked around the sun + a soft warm horizon band
  float glow = exp(-sunDist * 5.0);
  col += uSkyHaze * glow * uSunI * 0.5 * aboveHorizon;
  float horizonBand = pow(1.0 - h, 2.4);
  col += uSkyHaze * horizonBand * 0.12 * uSunI * aboveHorizon;

  // ── stars (night) ─────────────────────────────────────────────────────────
  if (uStars > 0.001) {
    vec2 sp = uv * asp * 24.0;
    vec2 sid = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float sr = hash21(sid);
    vec2 soff = (vec2(hash21(sid + 1.3), hash21(sid + 2.7)) - 0.5) * 0.6;
    float star = step(0.986, sr) * smoothstep(0.09, 0.0, length(sf - soff));
    float tw = 0.55 + 0.45 * sin(t * 3.0 + sr * 40.0);
    col += vec3(0.9, 0.93, 1.0) * star * tw * uStars * smoothstep(0.05, 0.5, uv.y);
  }

  // ── sun / moon disc + glare ───────────────────────────────────────────────
  if (uSunI > 0.001) {
    float disc = smoothstep(0.055, 0.032, sunDist);
    float glare = pow(max(0.0, 1.0 - sunDist), 12.0);
    // moon reads cooler with faint maria; the sun blooms warm.
    float moonTex = uIsMoon * (0.82 + 0.18 * fbm(toSun * 26.0));
    vec3 discCol = mix(uSunColor * 1.7, uSunColor * (0.9 * moonTex + 0.1), uIsMoon);
    col += discCol * disc * aboveHorizon;
    col += uSunColor * glare * uSunI * (1.0 - uIsMoon * 0.5) * 0.7 * aboveHorizon;
  }

  // ── clouds (two parallax layers, sun-lit silver lining) ───────────────────
  float topBias = smoothstep(-0.1, 0.65, uv.y); // clouds live in the sky, thin near the ground
  vec2 sunDir = normalize(uSunPos - uv + 1e-4);

  // far layer — slower, softer, for depth
  float dFar = clouds(uv + vec2(0.0, 0.05), t, 2.0, 0.015);
  // near layer — faster, more detailed
  float dNear = clouds(uv, t, 3.4, 0.028);
  float density = mix(dFar, dNear, 0.62);

  float thr = mix(0.72, 0.12, clamp(uCloud, 0.0, 1.0));
  float mask = smoothstep(thr, thr + 0.22, density) * topBias;

  // fake self-shadow / silver lining: compare density toward the sun
  float dL = clouds(uv + sunDir * 0.03, t, 3.4, 0.028);
  float lit = clamp((density - dL) * 6.5 + 0.42, 0.0, 1.0);

  // clouds lit by the ambient light LEVEL (dark at night), high contrast between
  // the shadowed underside and the sunlit top; storm clouds nearly swallow light.
  vec3 shadowCol = mix(vec3(0.42, 0.45, 0.5), vec3(0.05, 0.06, 0.09), uCloudDark) * (0.32 + 0.68 * day);
  vec3 litCol = mix(vec3(0.97), uSunColor, 0.4) * (0.28 + 0.72 * day);
  vec3 cloudCol = mix(shadowCol, litCol, lit);
  cloudCol = mix(cloudCol, cloudCol * 0.32, uStorm * 0.82);
  col = mix(col, cloudCol, clamp(mask, 0.0, 1.0));

  // silver lining where the sun sits behind thin cloud
  col += uSunColor * glow * mask * (1.0 - uCloudDark) * 0.5 * aboveHorizon;

  // ── fog ───────────────────────────────────────────────────────────────────
  if (uFog > 0.001) {
    float fn = fbm(uv * vec2(2.2, 1.3) + vec2(t * 0.03, t * 0.008));
    float fogMask = uFog * (0.45 + 0.55 * fn) * smoothstep(1.0, 0.05, uv.y);
    vec3 fogCol = mix(vec3(0.74, 0.77, 0.82), uSkyHorizon * 1.05, 0.5) * (0.4 + 0.6 * day);
    fogCol = mix(fogCol, fogCol * 0.5, uStorm * 0.3);
    col = mix(col, fogCol, clamp(fogMask, 0.0, 0.88));
  }

  // ── rain ──────────────────────────────────────────────────────────────────
  if (uRain > 0.001) {
    float slant = 0.12 + uWind * 0.35;
    float r = 0.0;
    r += rainLayer(uv * asp, t, 60.0, 2.4, slant) * 0.9;
    r += rainLayer(uv * asp + 11.3, t, 90.0, 3.3, slant) * 0.6;
    r += rainLayer(uv * asp + 23.1, t, 130.0, 4.2, slant) * 0.4;
    col += vec3(0.8, 0.86, 0.96) * r * uRain * intens * 0.7;
    col *= 1.0 - uRain * 0.08; // wet, slightly darker air
  }

  // ── snow ──────────────────────────────────────────────────────────────────
  if (uSnow > 0.001) {
    float s = 0.0;
    s += snowLayer(uv * asp, t, 18.0, 0.9, 0.25) * 1.0;
    s += snowLayer(uv * asp + 5.2, t, 30.0, 1.3, 0.35) * 0.7;
    s += snowLayer(uv * asp + 13.7, t, 46.0, 1.8, 0.5) * 0.45;
    col += vec3(1.0) * clamp(s, 0.0, 1.0) * uSnow * intens * (0.55 + 0.45 * day);
  }

  // ── lightning ─────────────────────────────────────────────────────────────
  if (uStorm > 0.001) {
    float seg;
    float flash = strikeEnv(t, seg) * uStorm;
    // sky-wide brighten
    col += vec3(0.6, 0.68, 1.0) * flash * 0.55;
    // a jagged bolt
    float bx = 0.2 + 0.6 * hash21(vec2(seg, 9.1));
    float jag = (fbm(vec2(uv.y * 9.0, seg * 3.0)) - 0.5) * 0.08;
    float path = bx + jag + 0.02 * sin(uv.y * 40.0 + seg);
    float bolt = smoothstep(0.012, 0.0, abs(uv.x - path)) * smoothstep(0.0, 0.12, uv.y) * step(uv.y, 0.96);
    col += vec3(0.82, 0.88, 1.0) * bolt * flash * 5.0;
  }

  // ── grade: vignette + gentle filmic lift + dither ─────────────────────────
  float vig = smoothstep(1.3, 0.4, length((uv - 0.5) * vec2(1.0, 1.08)));
  col *= mix(0.76, 1.0, vig);
  // No global tonemap — it milked the blue out of clear skies. Let the sun and
  // lightning clip to white naturally, and lift saturation a touch for richness.
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, 1.18);
  col += (hash21(uv * uRes + t) - 0.5) / 255.0; // dither out banding

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Uniform names the renderer binds; kept here so glsl.ts is the single source.
export const UNIFORMS = [
  "uRes", "uTime", "uIntensity",
  "uSunPos", "uSunI", "uIsMoon", "uSunColor",
  "uSkyTop", "uSkyHorizon", "uSkyHaze",
  "uCloud", "uCloudDark", "uRain", "uSnow", "uFog", "uStorm", "uStars", "uWind",
] as const;
