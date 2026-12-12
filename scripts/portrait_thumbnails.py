"""Regenerate the compact game portraits from the transparent dossier artwork. Requires Pillow."""
from pathlib import Path

from PIL import Image

portraits = Path(__file__).resolve().parents[1] / "public" / "art" / "portraits"
small = portraits / "compact"
small.mkdir(exist_ok=True)

for source in sorted(portraits.glob("*.webp")):
    with Image.open(source) as head:
        if head.mode != "RGBA" or head.getchannel("A").getextrema() != (0, 255):
            raise ValueError(f"{source.name} needs transparent space around an opaque head")
        head.thumbnail((144, 144), Image.Resampling.LANCZOS)
        head.save(small / source.name, format="WEBP", quality=86, method=6)
