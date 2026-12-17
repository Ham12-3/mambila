#!/usr/bin/env python3
"""
Make reference images easy for Claude Code to use:
  1. Shrinks any photo wider than 2000 px (a copy goes in _originals/), so Claude reads them fast.
  2. Makes contact_sheet.jpg in every reference folder: all photos in one image, each labelled with its file name.
  3. Writes reference/INDEX.md: every image, its size, and its caption from captions.md.

Run after adding photos:  python3 scripts/index_references.py
Needs: pillow
"""
from pathlib import Path
import math
import re
import shutil

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "reference"
EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic"}
MAX_W = 2000
THUMB = 360


def images_in(folder: Path):
    return sorted(p for p in folder.iterdir()
                  if p.is_file() and p.suffix.lower() in EXTS and p.name != "contact_sheet.jpg")


def captions(folder: Path):
    out = {}
    for f in ("captions.md", "notes.md"):
        cf = folder / f
        if cf.exists():
            for line in cf.read_text(encoding="utf-8").splitlines():
                m = re.match(r"\s*-\s*([^|]+?)\s*\|\s*(.+)", line)
                if m and not m.group(1).startswith("ngel-nyaki-edge-01"):
                    out[m.group(1).strip()] = m.group(2).strip()
    return out


def shrink(p: Path):
    try:
        im = Image.open(p)
    except Exception as e:
        return None, f"cannot open ({e})"
    im = ImageOps.exif_transpose(im)
    if im.width > MAX_W:
        backup = p.parent / "_originals" / p.name
        backup.parent.mkdir(exist_ok=True)
        if not backup.exists():
            shutil.copy2(p, backup)
        im = im.convert("RGB")
        im.thumbnail((MAX_W, MAX_W * 4))
        p_new = p.with_suffix(".jpg")
        im.save(p_new, quality=90)
        if p_new != p:
            p.unlink()
        p = p_new
    return p, f"{im.width}x{im.height}"


def contact_sheet(folder: Path, imgs):
    if not imgs:
        return
    cols = min(4, len(imgs))
    rows = math.ceil(len(imgs) / cols)
    cell_h = THUMB * 3 // 4 + 24
    sheet = Image.new("RGB", (cols * (THUMB + 6) + 6, rows * (cell_h + 6) + 6), "white")
    draw = ImageDraw.Draw(sheet)
    for i, p in enumerate(imgs):
        try:
            im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
        except Exception:
            continue
        im.thumbnail((THUMB, THUMB * 3 // 4))
        x = 6 + (i % cols) * (THUMB + 6)
        y = 6 + (i // cols) * (cell_h + 6)
        sheet.paste(im, (x, y))
        draw.text((x + 2, y + THUMB * 3 // 4 + 4), p.name[:48], fill="black")
    sheet.save(folder / "contact_sheet.jpg", quality=85)


def main():
    lines = ["# Reference index", "",
             "Auto-made by scripts/index_references.py. Each folder also has contact_sheet.jpg (all photos in one image).", ""]
    total = 0
    folders = sorted({p.parent for p in REF.rglob("*")
                      if p.is_file() and p.suffix.lower() in EXTS and "_originals" not in p.parts})
    for folder in folders:
        caps = captions(folder)
        imgs = []
        rel = folder.relative_to(ROOT)
        lines.append(f"## {rel}")
        lines.append("")
        for p in images_in(folder):
            p2, info = shrink(p)
            if p2 is None:
                lines.append(f"- {p.name}: {info}")
                continue
            imgs.append(p2)
            cap = caps.get(p2.name) or caps.get(p.name) or "(no caption yet, add one in captions.md or notes.md)"
            lines.append(f"- `{rel / p2.name}` ({info}): {cap}")
        contact_sheet(folder, imgs)
        total += len(imgs)
        lines.append("")
    (REF / "INDEX.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Indexed {total} images in {len(folders)} folders -> reference/INDEX.md")


if __name__ == "__main__":
    main()
