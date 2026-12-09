// Chicora liquid wallpaper: domain-warped fbm flowing between the brand colours.
precision highp float;

uniform float uTime;
uniform vec2  uRes;
uniform vec2  uMouse;   // 0..1
uniform float uLight;   // 0 = dark theme, 1 = light theme
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.2;
  float t = uTime * 0.045;

  // the cursor gently pulls the liquid
  vec2 m = (uMouse - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.2;
  float pull = exp(-dot(p - m, p - m) * 1.4) * 0.35;

  vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(p + 3.5 * q + vec2(1.7, 9.2) + t * 1.3 + pull),
                fbm(p + 3.5 * q + vec2(8.3, 2.8) - t * 0.9));
  float f = fbm(p + 3.0 * r);

  vec3 apricot = vec3(1.00, 0.70, 0.42);
  vec3 rose    = vec3(1.00, 0.37, 0.49);
  vec3 violet  = vec3(0.69, 0.30, 1.00);
  vec3 night   = vec3(0.05, 0.035, 0.09);
  vec3 cream   = vec3(0.98, 0.95, 0.97);

  vec3 col = mix(violet, rose, smoothstep(0.2, 0.75, f));
  col = mix(col, apricot, smoothstep(0.55, 0.95, length(q) * f));

  vec3 base = mix(night, cream, uLight);
  float amount = mix(0.62, 0.48, uLight) * smoothstep(0.15, 0.85, f + r.x * 0.35);
  col = mix(base, col, amount);

  // soft highlight bands — the "liquid" sheen
  float sheen = smoothstep(0.62, 0.66, fbm(p * 1.6 + r * 2.0 + t)) - smoothstep(0.66, 0.74, fbm(p * 1.6 + r * 2.0 + t));
  col += sheen * mix(0.10, 0.18, uLight);

  // vignette
  float v = smoothstep(1.35, 0.35, length(uv - 0.5) * 1.6);
  col *= mix(mix(0.55, 0.88, uLight), 1.0, v);

  gl_FragColor = vec4(col, 1.0);
}
