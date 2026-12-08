"""Create the release figure directly from the scored donor folds."""

import json
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from marker_source import DATA, ROOT


def main():
    report = json.loads((DATA / "marker-study.json").read_text())
    plt.rcParams.update(
        {
            "font.family": "DejaVu Sans",
            "axes.spines.top": False,
            "axes.spines.right": False,
            "font.size": 10,
            "axes.axisbelow": True,
        }
    )
    fig, (a, b) = plt.subplots(
        1, 2, figsize=(10.5, 4.65), gridspec_kw={"width_ratios": [1.22, 1]}
    )
    fig.subplots_adjust(left=0.18, right=0.97, bottom=0.16, top=0.77, wspace=0.48)
    fig.patch.set_facecolor("#faf8f3")
    for ax in (a, b):
        ax.set_facecolor("#faf8f3")
        ax.spines["left"].set_visible(False)
        ax.spines["bottom"].set_color("#aba69c")
        ax.tick_params(axis="both", length=0, pad=5)
        ax.grid(axis="x", color="#e2ded5")
    fig.suptitle(
        "Does neighboring tissue help predict MUC2?",
        x=0.03,
        y=0.96,
        ha="left",
        fontsize=20,
        fontweight="medium",
    )
    fig.text(
        0.031,
        0.855,
        "Eight held-out duodenum donors  /  1,800 measured cells per patch",
        color="#59574f",
    )
    keys = [
        "median",
        "linearCell",
        "linearSpatial",
        "cell",
        "spatial",
        "shuffled",
        "matchedCell",
        "matchedSpatial",
        "robustCell",
        "robustSpatial",
    ]
    labels = [
        "Training median",
        "Linear · cell",
        "Linear · spatial",
        "Additive · cell",
        "Additive · spatial",
        "Shuffled context",
        "Matched L2 · cell*",
        "Matched L2 · spatial*",
        "Robust · cell*",
        "Robust · spatial*",
    ]
    scores = [report["macroMae"][k] for k in keys]
    colors = [
        "#68695e" if k not in ("spatial", "robustSpatial") else "#aa512c" for k in keys
    ]
    a.barh(range(len(keys)), scores, color=colors, height=0.42)
    a.set_yticks(range(len(keys)), labels)
    a.invert_yaxis()
    a.set_xlim(0, 0.37)
    for i, v in enumerate(scores):
        a.text(v + 0.006, i, f"{v:.3f}", va="center", fontsize=9)
    a.set_title("Mean absolute error", loc="left", fontsize=12, pad=12)
    a.set_xlabel("Normalized fluorescence (z units)")
    folds = report["folds"]
    gains = [f["mae"]["cell"] - f["mae"]["spatial"] for f in folds]
    b.axvline(0, color="#77766e", linewidth=1)
    b.hlines(range(len(folds)), 0, gains, color="#918c80", linewidth=1.5)
    b.scatter(
        gains,
        range(len(folds)),
        color=["#aa512c" if g > 0 else "#4d5047" for g in gains],
        s=35,
        zorder=3,
    )
    b.set_yticks(range(len(folds)), [f["donor"] for f in folds])
    b.invert_yaxis()
    b.set_title("Primary comparison by donor", loc="left", fontsize=12, pad=12)
    b.set_xlabel("Cell-only MAE − spatial MAE (z)")
    b.set_xlim(-0.09, 0.16)
    fig.text(
        0.03,
        0.012,
        "* Exploratory loss comparison at matched settings. Positive differences favor spatial context.",
        fontsize=9,
        color="#59574f",
    )
    fig.savefig(ROOT / "outputs" / "marker-benchmark.png", dpi=160)
    plt.close(fig)


if __name__ == "__main__":
    main()
