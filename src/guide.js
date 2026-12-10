import { referenceOrgan } from "./reference-organ.js";
import { guideField } from "./guide-field.js";
import "./guide.css";

const chapters = [
  [
    "organ",
    "Just past the stomach.",
    "Food enters the small intestine through the copper bend. It’s called the duodenum.",
    "Look at a tissue slice",
    "Reference anatomy · Drag to turn",
  ],
  [
    "section",
    "One slice of gut.",
    "This microscope map comes from another person’s duodenum. Each dot is a cell. Copper marks enterocytes, cells that help absorb nutrients.",
    "Look closer",
    "Measured slice · B006",
  ],
  [
    "neighbors",
    "Who is next door?",
    "Pick a dot. The lines join that cell to its eight closest neighbors. That little group is a cell neighborhood.",
    "Compare two places",
    "Copper · Nutrient-absorbing cells",
  ],
  [
    "sample",
    "Where you look matters.",
    "A researcher can image four squares. Move the fourth and see how the share of nutrient-absorbing cells changes.",
    "Open the field planner",
    "Measured slice · B006",
  ],
];
const $ = (id) => document.getElementById(id);
const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
export function guidedAtlas(source) {
  const organ = $("guideOrgan"),
    map = $("guideMap"),
    next = $("guideNext"),
    status = $("guideStatus");
  const drawOrgan = referenceOrgan(organ);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let page = -1,
    position = 0,
    swap = 0,
    choice = "A",
    compared = false,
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
    const message =
      neighborCount + " of 8 neighbors are nutrient-absorbing cells.";
    $("guideKey").textContent = message;
    status.textContent = message;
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
    if (move && f !== choice) compared = true;
    choice = f;
    const p = field.plans[f],
      share = ((100 * p.e) / p.n).toFixed(1) + "%";
    $("guideShare").textContent = share;
    $("guideWhole").textContent = whole + "% in the whole slice";
    $("sampleA").setAttribute("aria-pressed", String(f === "A"));
    $("sampleB").setAttribute("aria-pressed", String(f === "B"));
    $("guideMeasure").style.setProperty("--share", share);
    $("guideMeasure").style.setProperty("--whole", whole + "%");
    if (page === 3) {
      if (compared) {
        const closest =
          Math.abs(
            field.plans.A.e / field.plans.A.n - source.refCount / source.total,
          ) <=
          Math.abs(
            field.plans.B.e / field.plans.B.n - source.refCount / source.total,
          )
            ? "A"
            : "B";
        $("guideBody").textContent =
          "Moving one square changes which cells you count. Here, field " +
          closest +
          " gives a mix closer to the whole slice.";
      }
      const text = p.e + " of " + p.n + " selected cells are enterocytes.";
      $("guideKey").textContent = text;
      status.textContent =
        "Field " + f + ". " + text + " Whole slice: " + whole + " percent.";
    }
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
      const [id, title, body, action, key] = chapters[index];
      $("guide").dataset.chapter = id;
      $("guideTitle").textContent = title;
      $("guideBody").textContent = body;
      next.firstChild.nodeValue = action + " ";
      next.href = "#" + (chapters[index + 1]?.[0] || "plan");
      $("guideKey").textContent = key;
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
      if (previous >= 0 && index !== previous)
        $("guideTitle").focus({ preventScroll: true });
      if (index !== 2 && index !== 3) status.textContent = title + " " + body;
      animate();
    },
    suspend() {
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
