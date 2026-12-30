# Photo Travel Video website

A static, browser-only version of the travel video maker. Visitors name their trip,
select photos and music, adjust a few simple settings, and generate a downloadable
1080p MP4. The demo photos and soundtrack are included.

## Preview locally

From the repository root, with the Python dependencies installed:

```bash
python web/build.py
python -m http.server 8000 --directory web
```

Open <http://localhost:8000> in a recent desktop Chrome or Edge browser. Use HTTP
rather than opening `index.html` directly. On localhost and HTTPS, the browser can
use its video encoders.

## Publish with GitHub Pages

1. In the repository's **Settings → Pages**, select **GitHub Actions** as the source.
2. Push these changes to `main` or `master`, or run **Deploy travel video website**
   from the Actions tab.
3. Open the URL shown by the deployment job.

The workflow builds the static assets and publishes only `/web`. All paths are
relative, including worker and asset paths, so project sites work under a
repository subpath. There is no server application, account, or API key to set up.
Generated assets in `web/assets/` are ignored by Git and rebuilt during deployment.
`web/assets/preview.png` is tracked separately as the social-sharing image. Open
Graph and Twitter card metadata reference its public URL in the initial HTML.

## How generation works

The [Pyodide runtime](https://pyodide.org/en/0.29.3/) executes the repository's
Python code in WebAssembly inside a dedicated browser worker. In Chrome this runs
on V8. Python handles EXIF extraction, GPS routes, sleep adjustment, camera
planning, photo markers, titles, timeline, and frame drawing. The native CLI and
website use the same `render_frames` function; the renderer is not translated into
JavaScript.

JavaScript handles file selection, Web Audio decoding, the form, and encoding.
[Mediabunny](https://mediabunny.dev/guide/writing-media-files) feeds Python-drawn
frames to WebCodecs and packages H.264 video and AAC audio into an MP4. Only a
small number of frames are held at a time, and encoder backpressure is awaited.
Native FFmpeg and Cairo cannot run as native libraries in browser Python: the CLI
continues using them, while the static build bundles PNG versions of the same
vehicle artwork for browser use.

Dependencies are pinned in `worker.js`: Pyodide 0.29.3 and Mediabunny 1.66.7.
The browser photo metadata checker, exifr 7.1.3, is pinned in `app.js`. These
libraries are downloaded from jsDelivr. Python packages (Pillow, pyproj, tqdm,
and tzdata) come from that Pyodide release. The static build includes the current
Python sources, demo configuration, vehicle icons, bundled fonts and licenses.
After changing Python code or demo assets, run the build again for local previews.

## Defaults and limits

The renderer loads `examples/demo/config.json` at build time. The interface exposes
the default vehicle, photo size, route line color, sleep adjustment, time
compression, and time zone; the other rendering settings follow the demo except
for the timing adjustments below. The website uses the selected vehicle throughout,
rather than the demo's numbered vehicle ranges.

- Time compression: **0.3, 0.5 (default), 0.8, or 1.0**. Lower values even out
  differences between short and long capture gaps. Higher values preserve more
  contrast, within segment timing limits. The browser uses compressed route timing
  and disables the demo’s minimum-speed floor so the selected pacing takes effect.
  Music still sets the total video length.
- Photo size: **8–30%**, default **15%**. This keeps the photo markers useful without
  covering most of the map.
- Photos: **2–60**, at most **200 MB** combined; original JPEG, PNG, or TIFF files.
  Choose device files from the picker or explicitly open the photo library. Photos
  without valid GPS coordinates are filtered immediately after selection; if none
  have valid coordinates, a focused error appears and the previous selection is
  kept. The Python renderer checks capture times and reports other unusable photos.
  At least two accepted photos with distinct capture times are required. Oversized
  selections show a focused error beside the picker with the selected count or size
  and keep the previous selection.
- Music: **1–180 seconds**, at most **30 MB**, mono or stereo. The browser must be
  able to decode it. The demo soundtrack is used by default.
- Title: at most **80 characters**; subtitle: at most **100**. Blank fields use
  the demo title and subtitle.
- Output: **1920 × 1080, 30 FPS**, matching the demo. Runtime matches music to
  within video-frame precision.

The per-photo estimate is soundtrack length divided by the selected photo count;
it is recalculated using accepted photos after metadata checks. It describes
average pacing, including travel and title cards, rather than a fixed display
interval. Photo markers remain on the map and their visible time varies.

Photos, decoded music, and generated video stay in browser memory. Photo location
metadata is read locally in the browser. Closing the tab loses them unless the video
was downloaded. Map tile requests go to Esri and reveal the requested map areas to
that provider. Python and library downloads contact the CDN. First use can involve
large downloads and rendering can take several minutes; desktop browsers are
recommended. Cancellation terminates the worker immediately and keeps the form
inputs. Codec support is checked before the Python runtime is loaded, with a useful
error on unsupported browsers.

## Checks

```bash
python -m unittest discover -s tests -v
```

`tests/test_browser_frames.py` verifies that the shared frame stream produces the
music-fitted frame count without launching a native encoder. For a complete smoke
test, serve `/web`, choose the demo photos, generate the MP4, play it, and download
it. Also check custom music, missing EXIF metadata, cancellation, and a narrow
mobile viewport.
