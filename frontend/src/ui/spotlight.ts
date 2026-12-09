/** One delegated pointer listener drives the cursor spotlight on every glass card
 *  (desktop pointers only), coalesced into a single animation frame. */
export function initSpotlight() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  let pending: PointerEvent | null = null;
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!pending) requestAnimationFrame(apply);
      pending = e;
    },
    { passive: true },
  );
  function apply() {
    const e = pending!;
    pending = null;
    const card = (e.target as Element)?.closest?.(".glass") as HTMLElement | null;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }
}
