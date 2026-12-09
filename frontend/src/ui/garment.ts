// Product illustrations drawn in SVG, used until real photos are uploaded (image_url).
import { esc, raw, type SafeHtml } from "../lib/html";

export const PALETTES: Record<string, [string, string]> = {
  rose: ["#ffc2cf", "#ff5e7e"],
  sand: ["#f6e3c4", "#c79a5f"],
  ink: ["#8d9ccc", "#28305c"],
  olive: ["#d4dd9c", "#68783a"],
  sky: ["#c4e6ff", "#3f8fe8"],
  plum: ["#e0b6ff", "#7a3ec8"],
  steel: ["#f4f6f8", "#9aa4af"],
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
  // électroménager (front views; open subpaths draw door lines and handles)
  fridge: "M62 22h76a10 10 0 0 1 10 10v168a10 10 0 0 1-10 10H62a10 10 0 0 1-10-10V32a10 10 0 0 1 10-10z M52 92h96 M130 42v32 M130 108v52",
  washer: "M54 48h92a10 10 0 0 1 10 10v140a10 10 0 0 1-10 10H54a10 10 0 0 1-10-10V58a10 10 0 0 1 10-10z M44 78h112 M60 142a40 40 0 1 0 80 0a40 40 0 1 0-80 0z M74 142a26 26 0 1 0 52 0a26 26 0 1 0-52 0z M58 63h26 M124 63a5 5 0 1 0 10 0a5 5 0 1 0-10 0z",
  stove: "M54 58h92a10 10 0 0 1 10 10v130a10 10 0 0 1-10 10H54a10 10 0 0 1-10-10V68a10 10 0 0 1 10-10z M44 88h112 M60 73a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M80 73a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M110 73a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M130 73a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M66 110h68v70H66z M70 100h60",
  microwave: "M40 92h120a10 10 0 0 1 10 10v76a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10v-76a10 10 0 0 1 10-10z M44 106h80v68H44z M136 92v96 M146 112h14 M146 124h14 M146 136h14 M146 160a7 7 0 1 0 14 0a7 7 0 1 0-14 0z",
  aircon: "M34 78h132a12 12 0 0 1 12 12v34a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12V90a12 12 0 0 1 12-12z M36 122h128 M36 128h128 M140 92h16 M64 154q10 12 0 24q-10 12 0 24 M100 154q10 12 0 24q-10 12 0 24 M136 154q10 12 0 24q-10 12 0 24",
  vacuum: "M120 24h16v10h-6l-14 118h-8l14-118h-2z M68 150h72a16 16 0 0 1 16 16v22a16 16 0 0 1-16 16H68a16 16 0 0 1-16-16v-22a16 16 0 0 1 16-16z M60 204a10 10 0 1 0 20 0a10 10 0 1 0-20 0z M128 204a10 10 0 1 0 20 0a10 10 0 1 0-20 0z",
  dishwasher: "M54 40h92a10 10 0 0 1 10 10v150a10 10 0 0 1-10 10H54a10 10 0 0 1-10-10V50a10 10 0 0 1 10-10z M44 70h112 M80 84h40 M58 55h12 M78 55h12 M120 55a5 5 0 1 0 10 0a5 5 0 1 0-10 0z",
  other: "M58 60h84a12 12 0 0 1 12 12v116a12 12 0 0 1-12 12H58a12 12 0 0 1-12-12V72a12 12 0 0 1 12-12z M88 60V40 M112 60V40 M76 104h48 M76 124h48 M76 144h30",
  // accessoires
  wallet: "M40 80h120a10 10 0 0 1 10 10v80a10 10 0 0 1-10 10H40a10 10 0 0 1-10-10V90a10 10 0 0 1 10-10z M118 110h52v32h-52z M132 126a6 6 0 1 0 12 0a6 6 0 1 0-12 0z M40 96h70",
  belt: "M14 110h128v22H14z M142 98h42v46h-42z M152 108h22v26h-22z M30 121h4 M50 121h4 M70 121h4",
  watch: "M80 30h40l3 40H77z M77 170h46l-3 40H80z M50 120a50 50 0 1 0 100 0a50 50 0 1 0-100 0z M64 120a36 36 0 1 0 72 0a36 36 0 1 0-72 0z M100 96v24l16 10 M150 112h8v16h-8z",
  sunglasses: "M26 100h64v24c0 20-12 32-32 32s-32-12-32-32z M110 100h64v24c0 20-12 32-32 32s-32-12-32-32z M90 108q10-8 20 0 M26 102l-12-8 M174 102l12-8",
  jewelry: "M60 140a40 40 0 1 0 80 0a40 40 0 1 0-80 0z M72 140a28 28 0 1 0 56 0a28 28 0 1 0-56 0z M86 82l14-18 14 18-14 18z M86 82h28",
  cap: "M30 150c0-50 28-80 64-80s64 30 64 80z M158 140h30a8 8 0 0 1 0 16h-30z M88 64a6 6 0 1 0 12 0a6 6 0 1 0-12 0z M94 72v78 M58 100q36-14 72 0",
  blender: "M70 34h60l-8 104H78z M64 148h72a10 10 0 0 1 10 10v40a10 10 0 0 1-10 10H64a10 10 0 0 1-10-10v-40a10 10 0 0 1 10-10z M92 178a8 8 0 1 0 16 0a8 8 0 1 0-16 0z M84 60h32 M86 86h28",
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
