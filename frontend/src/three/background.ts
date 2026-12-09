import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } from "three";
import frag from "./shaders/liquid.frag.glsl?raw";
import vert from "./shaders/liquid.vert.glsl?raw";

/** Full-screen GLSL wallpaper behind the glass UI. Falls back to the CSS gradient
 *  already painted on <body> if WebGL is unavailable. */
export function startBackground(canvas: HTMLCanvasElement) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
  } catch {
    canvas.remove();
    return;
  }
  // The wallpaper is blurred by the glass anyway: render it at reduced resolution.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1) * 0.6);

  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new Vector2(1, 1) },
    uMouse: { value: new Vector2(0.5, 0.5) },
    uLight: { value: document.documentElement.dataset.theme === "light" ? 1 : 0 },
  };
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms })));

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    uniforms.uRes.value.set(window.innerWidth, window.innerHeight);
    renderer.render(scene, camera);
  };
  resize();
  window.addEventListener("resize", resize);

  const target = new Vector2(0.5, 0.5);
  window.addEventListener("pointermove", (e) => target.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight), { passive: true });

  // theme changes animate uLight
  let lightTarget = uniforms.uLight.value;
  new MutationObserver(() => {
    lightTarget = document.documentElement.dataset.theme === "light" ? 1 : 0;
    if (reduced.matches) {
      uniforms.uLight.value = lightTarget;
      renderer.render(scene, camera);
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let last = performance.now();
  let frame = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    uniforms.uTime.value += dt;
    uniforms.uMouse.value.lerp(target, 0.03);
    uniforms.uLight.value += (lightTarget - uniforms.uLight.value) * 0.08;
    renderer.render(scene, camera);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (reduced.matches || document.hidden) {
      uniforms.uTime.value = 12;
      renderer.render(scene, camera); // one static, finished frame
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  document.addEventListener("visibilitychange", start);
  reduced.addEventListener("change", start);
  start();
  canvas.classList.add("ready");
}
