// The light that flows behind the account pages: one full-screen fragment shader, no image, no library. See `startAuraFlow`.
//
// What it draws, in the order the shader builds it: three ribbons whose centres undulate slowly and are bent by two nested noise fields (a « domain warp »),
// so they fold and unfold and the path never repeats; around each, a soft glow (its « body »), seen at three slightly different heights for the three colour
// channels (chromatic dispersion: that is where the iridescent edges come from); inside, about eighty fine parallel threads (« silk ») and a thin white
// core; along the flow the colour moves from violet to blue, with a small cyan and a small warm touch; at the fringe of the glow the light dissolves into a
// dot matrix (a nod to the dotted map of the reference). A pale lavender field in the light theme, deep night blue in the dark one; the middle of the page
// is calmer, where the card sits. Everything moves by `uTime` (a few hundredths of a unit per second): slow on purpose.

export const AURA_VERTEX = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

export const AURA_FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uView;
uniform float uDark;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.55;
  mat2 m = mat2(1.5, 1.1, -1.1, 1.5);
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = m * p; a *= 0.42; }
  return s;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float gauss(float d) { return exp(-d * d); }

// A ring of light drifting in the field: a thin bright band around a centre, its radius breathing slowly.
float ring(vec2 p, vec2 c, float r, float w, float t) {
  float d = length(p - c);
  float rr = r + 0.03 * sin(t * 0.21 + c.x * 4.0);
  return gauss((d - rr) / w);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p0 = (uv - 0.5) * vec2(asp, 1.0);
  float t = uTime;

  vec2 p = p0 + (uMouse - 0.5) * vec2(0.06, 0.04);
  p = rot(-0.52 + 0.12 * uView) * p;
  p.x += 0.40 * uView;

  // Two nested domain warps: the ribbons fold and unfold, and the path never repeats.
  vec2 q = vec2(fbm(p * vec2(0.55, 0.9) + vec2(t * 0.030, 0.0)), fbm(p * vec2(0.55, 0.9) + vec2(4.1, 7.7) + vec2(-t * 0.024, t * 0.014)));
  float w = fbm(p * 0.8 + 1.6 * q + vec2(1.7, 9.2) + t * 0.018);
  float y = p.y + (q.x - 0.5) * 0.95 + (w - 0.5) * 0.55;
  float x = p.x * 1.6 + q.y * 1.7;

  // Four ribbons of different weight, the outer ones thinner and more transparent: depth.
  float c1 = -0.50 + 0.10 * sin(x * 0.9 + t * 0.14);
  float c2 = -0.08 + 0.11 * sin(x * 0.7 - t * 0.11 + 1.9);
  float c3 =  0.30 + 0.09 * sin(x * 0.8 + t * 0.10 + 2.6);
  float c4 =  0.68 + 0.07 * sin(x * 0.6 + t * 0.08 + 4.1);
  float disp = 0.020;

  vec3 body;
  body.r = 0.80 * gauss((y - disp - c1) / 0.13) + 0.95 * gauss((y - disp - c2) / 0.15) + 0.80 * gauss((y - disp - c3) / 0.12) + 0.45 * gauss((y - disp - c4) / 0.10);
  body.g = 0.80 * gauss((y - c1) / 0.13) + 0.95 * gauss((y - c2) / 0.15) + 0.80 * gauss((y - c3) / 0.12) + 0.45 * gauss((y - c4) / 0.10);
  body.b = 0.80 * gauss((y + disp - c1) / 0.13) + 0.95 * gauss((y + disp - c2) / 0.15) + 0.80 * gauss((y + disp - c3) / 0.12) + 0.45 * gauss((y + disp - c4) / 0.10);

  // Silk: fine parallel threads (about ninety across the page), brightest at the heart of each ribbon.
  float th = pow(0.5 + 0.5 * sin(y * 6.2831853 * 90.0 + w * 9.0 + x * 0.6), 5.0);
  float heart = 0.8 * gauss((y - c1) / 0.09) + 0.95 * gauss((y - c2) / 0.10) + 0.8 * gauss((y - c3) / 0.08) + 0.4 * gauss((y - c4) / 0.07);
  float silk = th * heart;
  float core = 0.9 * gauss((y - c2 + 0.012) / 0.016) + 0.7 * gauss((y - c3 - 0.014) / 0.013) + 0.5 * gauss((y - c1 - 0.02) / 0.013);

  // Floating orbs and rings: soft light forms that wander across the field, in front of the ribbons.
  vec2 o1 = vec2(-0.55 + 0.18 * sin(t * 0.07), 0.42 + 0.12 * cos(t * 0.05));
  vec2 o2 = vec2( 0.62 + 0.16 * cos(t * 0.06), -0.30 + 0.10 * sin(t * 0.08));
  vec2 o3 = vec2( 0.05 + 0.22 * sin(t * 0.04 + 1.0), 0.05 + 0.14 * cos(t * 0.09));
  float orb = 0.7 * gauss(length(p0 - o1) / 0.20) + 0.5 * gauss(length(p0 - o2) / 0.16) + 0.35 * gauss(length(p0 - o3) / 0.12);
  float rings = 0.55 * ring(p0, o1, 0.26, 0.012, t) + 0.35 * ring(p0, o2, 0.20, 0.010, t + 3.0);
  float glint = 0.6 * gauss((length(p0 - o1) - 0.10) / 0.02);

  // Palette: violet, indigo, cyan and a warm rose, mixed along the flow and along the ribbon.
  float h = 0.5 + 0.5 * sin(x * 0.50 + q.x * 3.2 - t * 0.04);
  vec3 cViolet = vec3(0.486, 0.227, 0.929), cBlue = vec3(0.231, 0.510, 0.965), cCyan = vec3(0.404, 0.910, 0.976), cIndigo = vec3(0.388, 0.400, 0.945), cRose = vec3(0.976, 0.510, 0.741);
  vec3 tint = mix(cViolet, cBlue, smoothstep(0.0, 0.6, h));
  tint = mix(tint, cIndigo, 0.35 * smoothstep(0.2, 0.0, h));
  tint = mix(tint, cCyan, 0.55 * smoothstep(0.78, 1.0, h));
  tint = mix(tint, cRose, 0.40 * smoothstep(0.55, 0.9, orb) * (0.5 + 0.5 * sin(t * 0.13)));

  // Envelope: swells and thins along the stream; the centre (where the card sits) is calmer.
  float env = 0.62 + 0.38 * sin(p.x * 1.1 + q.x * 3.0 + t * 0.05);
  float calm = smoothstep(0.02, 0.62, length(p0 * vec2(0.85, 1.2)));
  float k = mix(0.50, 1.0, calm) * env;

  vec3 lightBase = mix(vec3(0.972, 0.975, 0.995), vec3(0.925, 0.935, 0.985), clamp(length(p0) * 0.95, 0.0, 1.0));
  vec3 darkBase = mix(vec3(0.050, 0.054, 0.115), vec3(0.030, 0.032, 0.075), clamp(length(p0) * 0.9, 0.0, 1.0));

  float glow = body.g * k;
  vec3 lightCol = lightBase * (1.0 - body * k * 0.60 * (1.0 - tint)) + tint * silk * k * 0.18;
  lightCol = mix(lightCol, vec3(1.0), clamp(core * k * 0.9, 0.0, 0.95));
  lightCol = mix(lightCol, tint * 0.9 + 0.1, clamp(orb * 0.22 + rings * 0.18, 0.0, 0.5));
  lightCol += glint * vec3(0.06, 0.07, 0.10);
  vec3 darkCol = darkBase + tint * (body * k * 0.34 + silk * k * 0.42) + vec3(0.8, 0.86, 1.0) * core * k * 0.5;
  darkCol += tint * (orb * 0.30 + rings * 0.22) + vec3(0.8, 0.86, 1.0) * glint * 0.18;
  vec3 col = mix(lightCol, darkCol, uDark);

  // Fine dot matrix at the fringe of the glow: a nod to the dotted map of the reference.
  float cell = 14.0 * (uRes.y / 900.0);
  float dd = length(fract(frag / cell) - 0.5);
  float dotMask = smoothstep(0.20, 0.09, dd);
  float fringe = smoothstep(0.08, 0.24, glow) * (1.0 - smoothstep(0.24, 0.50, glow)) * smoothstep(0.10, 0.50, length(p0 * vec2(0.9, 1.2)));
  vec3 dotCol = mix(tint * 0.78, mix(vec3(0.75, 0.80, 1.0), tint, 0.5), uDark);
  col = mix(col, dotCol, dotMask * fringe * 0.42);

  col += (hash(frag + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
