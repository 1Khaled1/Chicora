// Product illustrations drawn in SVG, used until real photos are uploaded (image_url).
import { esc, raw, type SafeHtml } from "../lib/html";

export const PALETTES: Record<string, [string, string]> = {
  rose: ["#ffc2cf", "#ff5e7e"],
  sand: ["#f6e3c4", "#c79a5f"],
  ink: ["#8d9ccc", "#28305c"],
  olive: ["#d4dd9c", "#68783a"],
  sky: ["#c4e6ff", "#3f8fe8"],
  plum: ["#e0b6ff", "#7a3ec8"],
};

const SHAPES: Record<string, string> = {
  tshirt: "M70 40l-38 18 14 34 18-7v105h72V85l18 7 14-34-38-18c-4 14-16 22-30 22S74 54 70 40z",
  shirt: "M72 38l-40 20 12 40 16-6v108h80V92l16 6 12-40-40-20-28 26z M100 64v136",
  dress: "M80 36h40l-4 34 14 18 30 112H40L70 88l14-18z",
  jacket: "M68 38L30 58l8 142h124l8-142-38-20-32 30z M100 68v132 M68 38l14 60 18-30 M132 38l-14 60-18-30",
  jeans: "M60 36h80l10 164h-36l-14-110-14 110H50z",
  hoodie: "M70 46c0-20 60-20 60 0l40 18-12 44-16-6v98H58v-98l-16 6-12-44z M84 46c6 20 26 20 32 0",
  bag: "M50 86h100l12 114H38z M76 86c0-40 48-40 48 0",
  shoes: "M30 150c0-24 10-46 24-56l26 22c22 10 54 14 82 18 14 2 22 12 22 26v14H30z",
  scarf: "M60 40h80c10 30-10 60 0 90 10 30-10 50 0 70h-36c-10-20 10-40 0-70-10-30 10-60 0-90H60z",
};

export function garment(kind: string, palette: string, title = ""): SafeHtml {
  const [a, b] = PALETTES[palette] ?? PALETTES.rose;
  const id = `gg-${kind}-${palette}`;
  const d = SHAPES[kind] ?? SHAPES.tshirt;
  return raw(`<svg class="garment" viewBox="0 0 200 240" role="img" aria-label="${esc(title)}">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <radialGradient id="${id}-s" cx="30%" cy="20%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="100" cy="218" rx="70" ry="8" fill="#000" opacity=".18"/>
  <path d="${d}" fill="url(#${id})" stroke="${b}" stroke-width="2" stroke-linejoin="round" fill-rule="evenodd"/>
  <path d="${d}" fill="url(#${id}-s)" fill-rule="evenodd"/>
</svg>`);
}
