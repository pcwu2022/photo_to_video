"""Load editable SVG vehicle assets as transparent sprites for video frames."""
import io
import os
from pathlib import Path
import sys
from ctypes.util import find_library

# macOS's system Python does not search Homebrew's Apple Silicon prefix.
# ctypes consults this environment variable when CairoSVG loads Cairo.
if sys.platform == "darwin" and find_library("cairo") is None:
    cairo_directory = Path("/opt/homebrew/lib")
    if (cairo_directory / "libcairo.2.dylib").is_file():
        fallback = os.environ.get(
            "DYLD_FALLBACK_LIBRARY_PATH",
            f"{Path.home() / 'lib'}:/usr/local/lib:/usr/lib",
        )
        os.environ["DYLD_FALLBACK_LIBRARY_PATH"] = f"{fallback}:{cairo_directory}"

from PIL import Image

from .vehicle_config import BUILT_INS

ICON_DIRECTORY = Path(__file__).resolve().parents[1] / "assets" / "icons"


def vehicle_icon(kind, path=None):
    """Load a north-facing built-in SVG or custom SVG/raster image."""
    if path is None:
        if kind not in BUILT_INS:
            raise ValueError(f"unknown icon: {kind!r}")
        source = ICON_DIRECTORY / f"{kind}.svg"
        size = (48, 72)
    else:
        source = Path(path)
        size = (72, 72)
    if sys.platform == "emscripten" and path is None:
        source = source.with_suffix(".png")
    if source.suffix.lower() == ".svg":
        import cairosvg

        # Rasterize once at higher resolution; the frame loop reuses rotated sprites.
        source_image = io.BytesIO(cairosvg.svg2png(
            bytestring=source.read_bytes(), url=source.resolve().as_uri(), scale=4))
    else:
        source_image = source
    with Image.open(source_image) as image:
        icon = image.convert("RGBA")
    icon.thumbnail(size, Image.Resampling.LANCZOS)
    return icon
