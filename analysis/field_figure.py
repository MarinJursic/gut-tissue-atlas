"""Draw the per-donor four-field results from the shipped benchmark."""

import json
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from field_planner import ROOT, DATA

study = json.loads((DATA / "field-study.json").read_text())
fig, ax = plt.subplots(figsize=(7.1, 4.0), layout="constrained")
fig.set_facecolor("#f6f5f1")
ax.set_facecolor("#f6f5f1")
for i, (d, section) in enumerate(study["sections"].items()):
    r = section["budgets"]["4"]
    a, b = r["match"]["error"], r["random"]["mean"]
    ax.plot([a, b], [i, i], color="#b2b1a7", lw=2, zorder=1)
    ax.scatter(
        b,
        i,
        marker="o",
        facecolors="#f6f5f1",
        edgecolors="#67695e",
        s=50,
        label="Random (mean)" if not i else None,
    )
    ax.scatter(
        a, i, color="#924027", s=46, zorder=3, label="Field planner" if not i else None
    )
ax.set_yticks(range(8), study["sections"].keys())
ax.invert_yaxis()
ax.set_xlim(0, 30)
ax.set_xlabel("Cell-type composition error (percentage points, lower is better)")
ax.set_title("Four fields per donor", loc="left", weight="bold", pad=16)
ax.legend(
    frameon=False, loc="upper left", bbox_to_anchor=(0, 1.02), ncol=2, borderaxespad=0
)
ax.margins(y=0.16)
ax.spines[["top", "right", "left"]].set_visible(False)
ax.tick_params(axis="both", length=0, pad=6)
ax.grid(axis="x", color="#dcdbd2", lw=0.6)
fig.savefig(ROOT / "outputs" / "field-benchmark.png", dpi=160)
