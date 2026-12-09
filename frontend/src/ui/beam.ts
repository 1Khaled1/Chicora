/** Keep each SVG beam rect matching its card. pathLength=100 on the rect makes the
 *  dash pattern size-independent, so only the geometry needs updating. */
export function sizeBeams(root: HTMLElement) {
  root.querySelectorAll<SVGSVGElement>("svg.beam").forEach((svg) => {
    const host = svg.parentElement!;
    const rect = svg.querySelector("rect")!;
    const fit = () => {
      const r = host.getBoundingClientRect();
      rect.setAttribute("x", "1");
      rect.setAttribute("y", "1");
      rect.setAttribute("width", String(Math.max(0, r.width - 2)));
      rect.setAttribute("height", String(Math.max(0, r.height - 2)));
    };
    fit();
    new ResizeObserver(fit).observe(host);
  });
}
