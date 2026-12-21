"""Build the PNG and ICO images from their SVG sources.

Sources and outputs, all in images/:
    app-icon.svg    -> icon-512.png, icon-192.png, apple-touch-icon.png, favicon.ico
    og-preview.svg  -> og-preview.png (the link preview on social sites)

Run it after you change one of the sources:
    python scripts/build_images.py

The script needs Pillow, and Chrome or Edge (see build_cv.py). The preview uses
the Segoe UI font, so build it on Windows to keep the same look.
"""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

from build_cv import ROOT, find_browser, run_browser

IMAGES = ROOT / "images"


def render(browser: str, folder: Path, source: str, width: int, height: int) -> Image.Image:
    page = folder / "page.html"
    page.write_text(
        f'<!DOCTYPE html><body style="margin:0"><img src="{(IMAGES / source).as_uri()}" '
        f'style="display:block;width:{width}px;height:{height}px">', encoding="utf-8")
    shot = folder / f"{source}.png"
    # The window is larger than the picture, because its frame takes some of the space.
    run_browser(browser, str(folder / "profile"), "--hide-scrollbars", "--force-device-scale-factor=1",
                f"--window-size={width + 200},{height + 200}", f"--screenshot={shot}", page.as_uri())
    if not shot.exists():
        sys.exit(f"The browser did not render {source}.")
    return Image.open(shot).convert("RGB").crop((0, 0, width, height))


def rounded(icon: Image.Image) -> Image.Image:
    """Cut the corners like favicon.svg (radius 7 of 32)."""
    mask = Image.new("L", icon.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, *icon.size), icon.width * 7 // 32, fill=255)
    result = icon.convert("RGBA")
    result.putalpha(mask)
    return result


def main() -> int:
    browser = find_browser()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as name:
        folder = Path(name)
        icon = render(browser, folder, "app-icon.svg", 512, 512)
        preview = render(browser, folder, "og-preview.svg", 1200, 630)

    for file, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
        icon.resize((size, size), Image.LANCZOS).save(IMAGES / file, optimize=True)
    rounded(icon).save(IMAGES / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    preview.save(IMAGES / "og-preview.png", optimize=True)
    print("Built the icons and the link preview in images/.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
