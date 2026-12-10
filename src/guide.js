import { referenceOrgan } from "./reference-organ.js";
import { guideField } from "./guide-field.js";
import "./guide.css";

const chapters = [
  [
    "organ",
    "Reference organ",
    "Look at a tissue slice",
    "The copper bend is the part of the small intestine just after the stomach.",
  ],
  [
    "section",
    "Measured tissue slice",
    "Look closer",
    "The slice is from a different person. Each dot is a cell. Copper dots are enterocytes, cells that absorb nutrients.",
  ],
  ["neighbors", "Cell neighbors", "Compare two places"],
  ["sample", "Four microscope fields", "Open the field planner"],
];
const $ = (id) => document.getElementById(id);
const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
export function guidedAtlas(source) {
  const organ = $("guideOrgan"),
    map = $("guideMap"),
    next = $("guideNext"),
    back = $("guideBack"),
    status = $("guideStatus");
  const drawOrgan = referenceOrgan(organ, () => {
    location.hash = "section";
  });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let page = -1,
    position = 0,
    swap = 0,
    choice = "A",
    frame = 0,
    active = false,
    neighborCount = 0;
  const field = guideField(
    map,
    source,
    (n) => {
      neighborCount = n;
      if (page === 2) announceNeighbors();
    },
    () => {
      location.hash = "neighbors";
    },
    (f) => selectField(f),
  );
  const whole = ((100 * source.refCount) / source.total).toFixed(1);
  function announceNeighbors() {
    status.textContent =
      "The lines mark the eight closest cells. " +
      neighborCount +
      " of 8 neighbors are nutrient-absorbing cells.";
  }
  function draw() {
    const t = ease(clamp(position)),
      organAlpha = 1 - ease(clamp(t / 0.83)),
      mapAlpha = ease(clamp((t - 0.35) / 0.65));
    organ.style.opacity = organAlpha;
    organ.style.visibility = organAlpha === 0 ? "hidden" : "visible";
    organ.style.transform =
      "translate(" + t * 7 + "%," + t * 12 + "%) scale(" + (1 + t * 0.48) + ")";
    map.style.opacity = mapAlpha;
    map.style.visibility = mapAlpha === 0 ? "hidden" : "visible";
    map.style.transform =
      "perspective(1100px) rotateY(" +
      -18 * (1 - t) +
      "deg) scale(" +
      (0.87 + 0.13 * t) +
      ")";
    if (organAlpha > 0) drawOrgan(t);
    field.paint(position, swap);
  }
  function animate() {
    cancelAnimationFrame(frame);
    const from = position,
      oldSwap = swap,
      target = page,
      endSwap = choice === "B" ? 1 : 0;
    const start = performance.now(),
      duration =
        from === target
          ? 610
          : Math.min(1500, 800 + Math.abs(target - from) * 185);
    function tick(now) {
      if (!active) return;
      const t = reduce.matches ? 1 : clamp((now - start) / duration),
        v = ease(t);
      position = t === 1 ? target : from + (target - from) * v;
      swap = t === 1 ? endSwap : oldSwap + (endSwap - oldSwap) * v;
      draw();
      if (t < 1) frame = requestAnimationFrame(tick);
      else frame = 0;
    }
    if (from === target && oldSwap === endSwap) draw();
    else tick(start);
  }
  function selectField(f, move = true) {
    choice = f;
    const p = field.plans[f],
      share = ((100 * p.e) / p.n).toFixed(1) + "%";
    $("guideShare").textContent = share;
    $("guideWhole").textContent = whole + "%";
    $("sampleA").setAttribute("aria-pressed", String(f === "A"));
    $("sampleB").setAttribute("aria-pressed", String(f === "B"));
    $("guideMeasure").style.setProperty("--share", share);
    $("guideMeasure").style.setProperty("--whole", whole + "%");
    if (page === 3)
      status.textContent =
        "Field " +
        f +
        ". " +
        p.e +
        " of " +
        p.n +
        " cells in four fields absorb nutrients. " +
        share +
        " in four fields and " +
        whole +
        "% in the whole slice.";
    if (move) animate();
  }
  $("sampleA").onclick = () => selectField("A");
  $("sampleB").onclick = () => selectField("B");
  const path = Array.from(document.querySelectorAll(".guide-path a"));
  const size = new ResizeObserver(() => {
    if (active) draw();
  });
  size.observe($("guideArt"));
  const priorMotion = () => {
    if (active) animate();
  };
  reduce.addEventListener("change", priorMotion);
  return {
    show(hash) {
      active = true;
      const index = Math.max(
          0,
          chapters.findIndex((c) => c[0] === hash),
        ),
        previous = page;
      page = index;
      const [id, , action, description] = chapters[index];
      const [backId, backName] = chapters[index - 1] || chapters[0];
      const focused = document.activeElement;
      $("guide").dataset.chapter = id;
      next.setAttribute("aria-label", action);
      next.title = action;
      next.href = "#" + (chapters[index + 1]?.[0] || "plan");
      back.setAttribute("aria-label", "Back to " + backName.toLowerCase());
      back.setAttribute("aria-disabled", String(index === 0));
      back.title = index === 0 ? "" : "Back to " + backName.toLowerCase();
      back.href = "#" + backId;
      back.tabIndex = index === 0 ? -1 : 0;
      $("guideCompare").hidden = index !== 3;
      path.forEach((a, i) =>
        i === index
          ? a.setAttribute("aria-current", "step")
          : a.removeAttribute("aria-current"),
      );
      organ.tabIndex = index === 0 ? 0 : -1;
      organ.setAttribute("aria-hidden", String(index !== 0));
      map.tabIndex = index === 1 || index === 2 ? 0 : -1;
      map.setAttribute("aria-hidden", String(index === 0));
      map.setAttribute("role", index === 1 ? "button" : "img");
      map.setAttribute(
        "aria-label",
        index === 1
          ? "Zoom into the outlined field. Click the square or press Enter."
          : index === 2
            ? "Select a cell to inspect its eight nearest neighbors. Use left and right arrow keys or tap a dot."
            : "Cell locations in a measured tissue section. Four outlines show microscope fields.",
      );
      if (previous < 0) position = index;
      if (index === 2) announceNeighbors();
      if (index === 3) selectField(choice, false);
      if (description) status.textContent = description;
      if (
        (focused === organ && index !== 0) ||
        (focused === map && map.tabIndex === -1) ||
        (focused === back && index === 0)
      )
        next.focus({ preventScroll: true });
      animate();
    },
    suspend() {
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
