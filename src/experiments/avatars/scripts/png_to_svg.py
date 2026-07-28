#!/usr/bin/env python3
"""
One-off conversion tool: traces the flat-color avatar_shapes PNGs into SVG
shapes using potrace, so the app can embed real SVG markup instead of raster
images. Not part of the built app - run manually, commit the resulting SVGs.

Requires the `potrace` CLI (`brew install potrace`).

Usage:
    python3 png_to_svg.py [--keep-png] [glob ...]

    glob defaults to avatar_shapes/**/*.png relative to this script.
"""
import argparse
import glob
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

from PIL import Image

SHAPES_DIR = Path(__file__).resolve().parent.parent / "avatar_shapes"
ALPHA_THRESHOLD = 128

POTRACE_ARGS = [
    "-t", "0",          # turdsize: keep every speckle (hair uses tiny dots on purpose)
    "-a", "1",           # corner threshold, matches potrace default
    "-O", "0.2",          # curve fitting tolerance, matches potrace default
]


def dominant_color(im: Image.Image) -> str:
    counter = Counter()
    for r, g, b, a in im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata():
        if a > ALPHA_THRESHOLD:
            counter[(r, g, b)] += 1
    if not counter:
        raise ValueError("image has no opaque pixels")
    (r, g, b), _ = counter.most_common(1)[0]
    return f"#{r:02x}{g:02x}{b:02x}"


def trace_to_svg(im: Image.Image, tmp_dir: Path) -> str:
    width, height = im.size
    alpha = im.split()[3]
    mask = alpha.point(lambda a: 0 if a > ALPHA_THRESHOLD else 255)

    pgm_path = tmp_dir / "mask.pgm"
    svg_path = tmp_dir / "trace.svg"
    mask.save(pgm_path)

    subprocess.run(
        [
            "potrace",
            "-b", "svg",
            "-W", f"{width}pt",
            "-H", f"{height}pt",
            *POTRACE_ARGS,
            "-o", str(svg_path),
            str(pgm_path),
        ],
        check=True,
        capture_output=True,
    )
    return svg_path.read_text()


def extract_path_ds(potrace_svg: str) -> list[str]:
    # potrace emits one <path> per connected region (no --group), so a
    # multi-blob shape (e.g. two eye dots) needs every match, not just the first.
    matches = re.findall(r'<path\s+d="([^"]+)"', potrace_svg)
    if not matches:
        raise ValueError("potrace produced no path")
    return matches


def build_svg(width: int, height: int, fill: str, path_ds: list[str]) -> str:
    paths = "".join(f'<path d="{d}"/>' for d in path_ds)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">'
        f'<g transform="translate(0,{height}) scale(0.1,-0.1)" fill="{fill}">'
        f'{paths}'
        f'</g></svg>\n'
    )


def convert_one(png_path: Path, tmp_dir: Path) -> Path:
    im = Image.open(png_path).convert("RGBA")
    fill = dominant_color(im)
    potrace_svg = trace_to_svg(im, tmp_dir)
    path_ds = extract_path_ds(potrace_svg)
    svg = build_svg(im.width, im.height, fill, path_ds)

    svg_path = png_path.with_suffix(".svg")
    svg_path.write_text(svg)
    return svg_path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("patterns", nargs="*", help="glob(s) of PNGs to convert")
    parser.add_argument("--keep-png", action="store_true", help="don't delete source PNGs")
    args = parser.parse_args()

    if shutil.which("potrace") is None:
        print("error: potrace not found on PATH (brew install potrace)", file=sys.stderr)
        return 1

    patterns = args.patterns or [str(SHAPES_DIR / "**" / "*.png")]
    png_paths = sorted({Path(p) for pattern in patterns for p in glob.glob(pattern, recursive=True)})

    if not png_paths:
        print("no PNGs matched", file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for png_path in png_paths:
            svg_path = convert_one(png_path, tmp_dir)
            print(f"{png_path} -> {svg_path.name}")
            if not args.keep_png:
                png_path.unlink()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
