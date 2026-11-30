"""Regenerate bundled UI fonts with Python, fonttools and brotli. Pages builds use the checked-in files."""
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "assets" / "fonts"


def interface_characters():
    modules = (
        "index.html", "app.mjs", "model.mjs", "map-engine.mjs", "table-view.mjs",
        "detail-format.mjs", "detail-view.mjs",
    )
    text = "".join((ROOT / file).read_text(encoding="utf-8") for file in modules)
    for file in ("theaters-master.json", "latest.json"):
        data = json.loads((ROOT / "theater-data" / file).read_text(encoding="utf-8"))
        text += json.dumps(data, ensure_ascii=False)
    return set(map(ord, text + "©ⓒ·°–—")) | set(range(32, 127))


def build_weight(style, characters):
    with TTFont(FONT_DIR / f"Pretendard-{style}.woff2", recalcTimestamp=False) as font:
        options = subset.Options()
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        slicer = subset.Subsetter(options=options)
        slicer.populate(unicodes=characters)
        slicer.subset(font)

        # The OFL reserves the original family name. Keep its copyright and license records.
        family = "Cinema Map UI"
        names = {
            1: family, 2: style, 3: f"CinemaMapUI-{style}-1", 4: f"{family} {style}",
            6: f"CinemaMapUI-{style}", 16: family, 17: style,
            21: family, 22: style, 25: "CinemaMapUI",
        }
        for entry in font["name"].names:
            if entry.nameID in names:
                entry.string = names[entry.nameID]
        font.save(FONT_DIR / f"CinemaMapUI-{style}.woff2")


if __name__ == "__main__":
    characters = interface_characters()
    for style in ("Regular", "SemiBold", "Bold"):
        build_weight(style, characters)
