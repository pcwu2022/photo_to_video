# Photo Travel Video

Turn geotagged photos into an animated travel video. A vehicle follows your route
on a map, photos appear at their capture locations, and you can add music, titles,
and a date timeline. The result is an H.264 MP4 rendered locally on your computer.

The Python package is named `photo_to_video`. Run the commands below from this
repository's root folder, which contains `requirements.txt` and `photo_to_video/`.

## 1. Set up Python and dependencies

You need **Python 3.10 or newer**. Python 3.12 is a good choice. Check the version
before creating your virtual environment:

```bash
python3 --version
```

### macOS

With [Homebrew](https://brew.sh/) installed, install Python and the Cairo graphics
library, then create an isolated environment for this project:

```bash
brew install python@3.12 cairo
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Use `python3.12` explicitly when creating the environment: macOS's `python3` may
point to Apple's older Python. The app automatically locates Homebrew's Cairo
library; you do not need to set `DYLD_FALLBACK_LIBRARY_PATH`.

### Linux

Install Python 3.10 or newer, its `venv` support, and Cairo using your distribution's
package manager. For example, on Ubuntu/Debian with a suitable Python version:

```bash
sudo apt install python3 python3-venv libcairo2
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

### Windows (PowerShell)

Install Python 3.12 and the Cairo native library, following
[CairoSVG's installation guide](https://cairosvg.org/documentation/). Then run:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

`requirements.txt` installs Pillow, PyProj, imageio-ffmpeg, tqdm, and CairoSVG.
Supported imageio-ffmpeg wheels include FFmpeg, so a separate FFmpeg installation
is usually unnecessary. To select an existing encoder executable, set
`IMAGEIO_FFMPEG_EXE`.

Confirm the environment is ready:

```bash
python --version
python -m photo_to_video --help
```

**Each time you open a new terminal**, return to the repository folder and activate
`.venv` again before using the commands below. On macOS/Linux, use
`source .venv/bin/activate`; on Windows, use `.venv\Scripts\Activate.ps1`.

If you already created `.venv` with Python 3.9, create a new environment using
Python 3.12, activate it, and reinstall the requirements. You can use another name,
such as `.venv312`, to keep the old environment while switching.

## 2. Create a project

Replace `my-trip` with your trip's name:

```bash
python -m photo_to_video init projects/my-trip
```

This creates the following files and folders:

```text
projects/my-trip/
├── config.json       # Video settings and paths
├── vehicles.json     # Default vehicle and vehicle changes
├── photos/           # Put your photos here
└── music/            # Put an optional soundtrack here
```

`init` refuses to overwrite an existing `config.json`. To work on an existing
project, edit its files and use `check` or `run` instead. If you initialize a folder
that already contains photos without a `photos/` folder, the app uses that
collection in place.

## 3. Add your photos

Copy your original photos into `projects/my-trip/photos/`. Subfolders are allowed.
The renderer needs at least two accepted photos with distinct capture times.
Photos must contain:

- GPS latitude and longitude in EXIF metadata.
- The original capture timestamp (`DateTimeOriginal`).

Supported filename extensions are `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, and
`.heic`; the image must also be readable by Pillow. HEIC needs a separately
installed and registered Pillow decoder. JPEG is the simplest starting point.
Exports and screenshots may lose the required metadata. Unreadable photos or
photos with missing/invalid metadata are reported as skipped.

The route follows capture time. You can keep the original filenames. If you want
numbered filenames before choosing vehicle ranges, preview and then apply:

```bash
python rename_photos.py projects/my-trip/photos --dry-run
python rename_photos.py projects/my-trip/photos
```

This renames files in that folder to `1.jpg`, `2.png`, etc., preserving extensions.
It sorts by EXIF capture time, then digitized/general EXIF time, falling back to
file modification time. Equal times use the original filename as a tie-breaker.
Subfolders and symbolic links are skipped. Renaming does not add missing metadata.

## 4. Edit the video settings

Open `projects/my-trip/config.json` in your editor. `init` writes every supported
setting, but you can keep a smaller file: omitted settings use defaults.
For a first silent video, you can replace the file with this complete config:

```json
{
  "photos": "photos",
  "vehicles": "vehicles.json",
  "output": "output/travel.mp4",
  "timezone": "America/New_York",
  "title": "MY TRIP",
  "subtitle": "NOVEMBER 2026",
  "music": null,
  "music_timing": "video",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "camera": "fly",
  "show_photos": true,
  "photo_size": 0.15,
  "show_timeline": true
}
```

Paths are relative to the project folder: `"photos"` means
`projects/my-trip/photos/`, and `"music/song.mp3"` means
`projects/my-trip/music/song.mp3`. Use valid JSON with double quotes, lowercase
`true`/`false`/`null`, and no comments or trailing commas.

| Setting | What to change |
| --- | --- |
| `timezone` | Set the capture timezone, such as `America/New_York` or `Asia/Tokyo`. It supplies missing capture offsets and sets the displayed timeline timezone. |
| `title`, `subtitle` | Opening and closing title text. Use an empty `title` to disable title cards. |
| `music` | Set an existing audio file path, or `null` for a silent video. |
| `music_timing` | `"video"` loops or trims music to the video; `"music"` fits the entire video to the song and requires a soundtrack. |
| `width`, `height`, `fps` | Default output is 1920 × 1080 at 30 FPS. Use 640 × 360 at 10 FPS for a quicker preview. |
| `camera` | `"fly"` follows the trip with changing zoom, `"follow"` tracks at a fixed journey zoom, and `"fixed"` shows the whole route. |
| `photo_size` | Photo diameter as a fraction of viewport width at the closest planned zoom. `0.15` means 15%. |
| `show_photos`, `show_timeline` | Show or hide photo markers and the date timeline. |
| `duration` | Movement baseline in seconds. The default `null` uses 90 seconds with default timing; speed controls, pauses, and titles affect the final runtime. |
| `plain_map` | Set to `true` for a schematic background with no map downloads. Default is `false`. |

To add music, copy a soundtrack into `music/` and change these two fields in your
config:

```json
{
  "music": "music/song.mp3",
  "music_timing": "music"
}
```

To return to a silent video, set `music` to `null` and `music_timing` to `"video"`.
See the [full configuration reference](docs/configuration.md) for timing, pauses,
route colors, camera controls, GPX input, custom artwork, and all other options.

## 5. Choose vehicles

Open `projects/my-trip/vehicles.json`. For a train throughout the trip, use:

```json
{
  "default_icon": "train",
  "icons": {},
  "ranges": []
}
```

Available built-in vehicles are `car`, `train`, `bullet_train`, `subway`, `plane`,
`boat`, and `bus`.

To switch to a boat for travel arriving at photos 5 through 8, use:

```json
{
  "default_icon": "train",
  "icons": {},
  "ranges": [
    {"start": 5, "end": 8, "icon": "boat"}
  ]
}
```

Ranges include both endpoints. Each leg uses its destination photo's vehicle;
photos outside the range use `default_icon`. Later rules win if ranges overlap.
The `default_icon` in this file overrides `vehicle` in `config.json`.

**Photo indices follow natural filename order**, so `2.jpg` precedes `10.jpg`.
Indices are assigned before metadata filtering and capture-time sorting; skipped
photos still occupy indices. Run the check below and inspect
`output/travel.photo-index.json` to confirm the mapping before assigning ranges.
If you rename or add photos, check the mapping again.

## 6. Check and render

First validate settings, photo metadata, vehicle rules, the route, and any music:

```bash
python -m photo_to_video check projects/my-trip
```

For a valid photo route, this writes `output/travel.photo-index.json` without
rendering a video or downloading map tiles. Review any skipped-photo messages.
A long-gap warning means the app inferred travel between widely separated capture
times; it does not by itself prevent rendering.

Then render:

```bash
python -m photo_to_video run projects/my-trip
```

The app prepares map tiles, selects an available H.264 encoder, and renders frames.
Normal geographic maps need internet access for tiles that are not already cached.
Photos stay local; tile requests contact the configured map provider. A successful
check can still be followed by a map, artwork, or encoder error during rendering.

With the default output path, the results are:

```text
projects/my-trip/output/
├── travel.mp4               # Finished video
├── travel.report.json       # Rendering and timing details
└── travel.photo-index.json  # Photo names, indices, and metadata results
```

Edit `config.json` or `vehicles.json` and repeat `check` and `run` whenever you want
to change the video. Repeated runs replace generated outputs; a failed encode
preserves the previous video. Downloaded tiles are kept in `.cache/photo-video/`
inside the project for reuse. `offline: true` requires all needed tiles to be
cached; use `plain_map: true` to avoid geographic tile downloads altogether.

For the existing Trainsgiving project:

```bash
python -m photo_to_video check projects/trainsgiving_2026
python -m photo_to_video run projects/trainsgiving_2026
```

## Troubleshooting

| Problem | What to do |
| --- | --- |
| `No module named photo_to_video` | Run from this repository's root folder and activate your virtual environment. |
| Missing Python package | Activate the environment, then run `python -m pip install -r requirements.txt`. |
| Python reports version 3.9 | Create and activate an environment with Python 3.10 or newer. On macOS, use `python3.12 -m venv` explicitly. |
| Cairo library cannot be loaded | On macOS, run `brew install cairo`; Homebrew's library is located automatically. On Linux, install the system Cairo library. |
| Music file does not exist | Correct the `music` path or set `music` to `null` and `music_timing` to `"video"`. |
| Too few accepted photos | Use original geotagged photos with distinct capture times; inspect the skipped-photo messages and photo index. |
| Unknown setting or invalid JSON | Check spelling and types against the configuration reference; remove comments and trailing commas. |
| Wrong vehicle | Check `vehicles.json` and the generated photo index. Its `default_icon` takes priority over the config's `vehicle`. |

## Examples and further reading

The included demo contains photos, music, and editable settings. It uses geographic
map tiles with its current config, so uncached tiles require internet access:

```bash
python -m photo_to_video check examples/demo
python -m photo_to_video run examples/demo
```

Its output is `examples/demo/output/travel.mp4`. Set `plain_map` to `true` in the
demo's config if you want to try it without map downloads.

- [Configuration reference](docs/configuration.md): every setting, allowed values, and defaults.
- [Rendering reference](docs/rendering.md): route construction, camera behavior, caching, and vehicle rules.
- [Converter guide](docs/converters.md): the original photo, GPX, and Timeline exports.
- [Desktop roadmap](docs/desktop-roadmap.md): proposed desktop UI work.
- [Third-party attribution](THIRD_PARTY_LICENSE.txt): licenses and attribution; bundled font licenses are in `photo_to_video/assets/fonts/`.

Local projects under `projects/`, generated videos, reports, and caches are ignored
by Git. `requirements-video.txt` remains a compatibility entry point; new setups
should use `requirements.txt`.

For development and the advanced flag-based CLI:

```bash
python -m unittest discover -s tests -v
python -m photo_to_video --help
python -m photo_to_video.video.photos_to_video --help
```
