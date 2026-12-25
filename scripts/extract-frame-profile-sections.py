"""Rebuild reference-only frame section images from the supplied PDF.

Usage: python3 scripts/extract-frame-profile-sections.py
Requires Pillow and Poppler's pdftoppm. No CAD geometry is redrawn or inferred.
The JSON manifest owns classification, original model spelling and source cells.
"""
import hashlib
import json
import math
import os
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "data/frameProfiles.reference.json"


def crop_fraction(page, bounds):
    x0, y0, x1, y1 = bounds
    return page.crop((round(x0 * page.width), round(y0 * page.height),
                      round(x1 * page.width), round(y1 * page.height)))


def overview(profiles, group, folder):
    candidates = [os.environ.get("FRAME_SECTION_FONT", ""),
                  "/System/Library/Fonts/STHeiti Medium.ttc",
                  "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"]
    cjk_font = next((path for path in candidates if path and Path(path).is_file()), None)
    font = ImageFont.truetype(cjk_font, 22) if cjk_font else ImageFont.load_default(size=22)
    small = ImageFont.truetype(cjk_font, 16) if cjk_font else ImageFont.load_default(size=16)
    columns, width, height = 4, 400, 360
    canvas = Image.new("RGB", (columns * width, 95 + math.ceil(len(profiles) / columns) * height), "#edf2f7")
    draw = ImageDraw.Draw(canvas)
    title = f"{'优先相框候选' if group == 'likely' else '扩展复核候选'} / {len(profiles)}款" if cjk_font else f"{group.upper()} FRAME CANDIDATES / {len(profiles)}"
    note = "依据截面形状初筛；用途和制造参数待确认。各图独立缩放，不代表相同比例。" if cjk_font else "Geometry-based review only. Application/dimensions unconfirmed. Images are not to a common scale."
    draw.text((24, 18), title, font=font, fill="#132d42")
    draw.text((24, 55), note, font=small, fill="#44566b")
    for index, profile in enumerate(profiles):
        x, y = (index % columns) * width + 10, 95 + (index // columns) * height
        draw.rounded_rectangle((x, y, x + width - 20, y + height - 12), radius=8, fill="white")
        section = Image.open(ROOT / "public" / profile["sectionImage"].lstrip("/"))
        section.thumbnail((width - 50, height - 95), Image.Resampling.LANCZOS)
        canvas.paste(section, (x + (width - 20 - section.width) // 2, y + 8 + (height - 95 - section.height) // 2))
        draw.text((x + 16, y + height - 76), profile["model"], font=font, fill="#132d42")
        cell = profile["source"]
        location = f"PDF 第{cell['page']}页 / 第{cell['row']}行{cell['column']}列" if cjk_font else f"PDF p{cell['page']} / row {cell['row']} / col {cell['column']}"
        if profile["sourceWarnings"]:
            location += " · 原表待核" if cjk_font else " / check source"
        draw.text((x + 16, y + height - 43), location, font=small, fill="#526578")
    folder.mkdir(parents=True, exist_ok=True)
    canvas.save(folder / f"{group}.png", optimize=True)


def main():
    manifest = json.loads(MANIFEST.read_text())
    source = ROOT / manifest["sourceDocument"]["path"]
    if hashlib.sha256(source.read_bytes()).hexdigest() != manifest["sourceDocument"]["sha256"]:
        raise ValueError("Source PDF changed; re-review the source cells before extracting.")
    profiles = manifest["profiles"]
    if len({p["id"] for p in profiles}) != len(profiles):
        raise ValueError("Duplicate profile IDs")
    with tempfile.TemporaryDirectory(prefix="frame-sections-") as temp:
        for page_number in sorted({p["source"]["page"] for p in profiles}):
            prefix = Path(temp) / f"page-{page_number}"
            subprocess.run(["pdftoppm", "-f", str(page_number), "-l", str(page_number),
                            "-singlefile", "-r", "144", "-png", str(source), str(prefix)], check=True)
            page = Image.open(prefix.with_suffix(".png")).convert("RGB")
            for profile in (p for p in profiles if p["source"]["page"] == page_number):
                source_cell = profile["source"]
                card = crop_fraction(page, source_cell["cardBoundsNormalized"])
                section = crop_fraction(page, source_cell["sectionBoundsNormalized"])
                bounds = ImageChops.difference(section, Image.new("RGB", section.size, "white")).getbbox()
                if not bounds:
                    raise ValueError(f"Empty section: {profile['model']}")
                section = ImageOps.expand(section.crop(bounds), border=24, fill="white")
                for key, img in (("sectionImage", section), ("sourceCardImage", card)):
                    target = ROOT / "public" / profile[key].lstrip("/")
                    target.parent.mkdir(parents=True, exist_ok=True)
                    img.save(target, optimize=True)
        for group in ("likely", "possible"):
            overview([p for p in profiles if p["classification"] == group], group,
                     ROOT / "docs/images/frame-profiles")
    print(f"Extracted {len(profiles)} sections and source cards; wrote 2 overviews.")


if __name__ == "__main__":
    main()
