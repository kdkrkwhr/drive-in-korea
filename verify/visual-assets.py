"""Check the two optional asset generators against compact, offline map and font fixtures."""
from importlib import import_module
import json
from pathlib import Path
from shutil import copyfile
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fontTools.ttLib import TTFont
from shapely.geometry import LineString, Point

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "scripts"))
atlas = import_module("build-regional-atlas")
fonts = import_module("build-ui-fonts")


class VisualAssets(unittest.TestCase):
    def test_regional_map(self):
        line = LineString([(126, 36), (127, 37)])
        layers = {
            "roads": [({"featurecla": "Road", "scalerank": rank}, line) for rank in (4, 9)],
            "rivers_lake_centerlines": [({}, line), ({}, LineString([(2, 0), (4, 2)]))],
            "admin_1_states_provinces_lines": [({"adm0_a3": country}, line) for country in ("KOR", "USA")],
            "populated_places": [({"adm0_a3": "KOR", "name_ko": "서울특별시", "pop_max": 10}, Point(126.98, 37.56))],
        }
        with TemporaryDirectory() as folder:
            output = Path(folder) / "map.json"
            with patch.object(atlas, "OUTPUT", output), patch.object(atlas, "records", side_effect=lambda _, name: layers[name]):
                atlas.build(Path(folder))
            result = json.loads(output.read_text(encoding="utf-8"))
        for name in ("roads", "majorRoads", "rivers", "boundaries"):
            self.assertEqual(result[name], [[[126, 36], [127, 37]]], name)
        self.assertEqual(result["places"], [["서울", 126.98, 37.56]])
        bundled = json.loads(atlas.OUTPUT.read_text(encoding="utf-8"))
        self.assertTrue(all(bundled[name] for name in result))
        self.assertIn("서울", [place[0] for place in bundled["places"]])

    def test_korean_font_subsets(self):
        characters = set(map(ord, "극장 지도 21:00"))
        for style in ("Regular", "SemiBold", "Bold"):
            with self.subTest(style=style), TemporaryDirectory() as folder:
                original = fonts.FONT_DIR / f"Pretendard-{style}.woff2"
                shipped = fonts.FONT_DIR / f"CinemaMapUI-{style}.woff2"
                destination = Path(folder)
                copyfile(original, destination / original.name)
                with patch.object(fonts, "FONT_DIR", destination):
                    fonts.build_weight(style, characters)
                with TTFont(original) as full, TTFont(shipped) as bundled, TTFont(destination / shipped.name) as generated:
                    for font in (bundled, generated):
                        self.assertEqual(font["name"].getDebugName(1), "Cinema Map UI")
                        for code in characters:
                            glyph = font.getBestCmap()[code]
                            self.assertEqual(font["hmtx"][glyph][0], full["hmtx"][full.getBestCmap()[code]][0])
                    self.assertLess(shipped.stat().st_size, original.stat().st_size)


if __name__ == "__main__":
    unittest.main(verbosity=2)
