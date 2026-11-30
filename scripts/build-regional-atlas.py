"""Build the optional regional map from Natural Earth 1:10m archives (pyshp 2.x and shapely)."""
import argparse
import json
from pathlib import Path

import shapefile
from shapely.geometry import box, shape

REGION = box(125.5, 33.0, 130.15, 38.65)
OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "korea-atlas.json"


def records(directory, name):
    with shapefile.Reader(str(directory / f"ne_10m_{name}.zip")) as source:
        for feature in source.iterShapeRecords(bbox=REGION.bounds):
            if feature.shape.shapeType:
                properties = {key.lower(): value for key, value in feature.record.as_dict().items()}
                yield properties, shape(feature.shape.__geo_interface__)


def line_parts(geometry):
    if geometry.geom_type == "LineString":
        if geometry.length > 0.015:
            yield [[round(x, 3), round(y, 3)] for x, y in geometry.coords]
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from line_parts(part)


def build(directory):
    data = {"roads": [], "majorRoads": [], "rivers": [], "boundaries": [], "places": []}
    layers = {"roads": "roads", "rivers_lake_centerlines": "rivers",
              "admin_1_states_provinces_lines": "boundaries"}
    for name, layer in layers.items():
        for properties, geometry in records(directory, name):
            if layer == "boundaries" and properties["adm0_a3"] != "KOR":
                continue
            if layer == "roads" and properties["featurecla"] != "Road":
                continue
            group = "majorRoads" if layer == "roads" and properties["scalerank"] <= 6 else layer
            simplified = geometry.intersection(REGION).simplify(0.005, preserve_topology=False)
            data[group].extend(line_parts(simplified))

    places = [(props, point) for props, point in records(directory, "populated_places")
              if props["adm0_a3"] == "KOR" and props["name_ko"]]
    for properties, point in sorted(places, key=lambda item: -item[0]["pop_max"]):
        label = properties["name_ko"]
        for suffix in ("특별자치시", "특별시", "광역시"):
            label = label.removesuffix(suffix)
        data["places"].append([label, round(point.x, 3), round(point.y, 3)])

    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory containing the four original ne_10m_*.zip files")
    build(parser.parse_args().directory)
