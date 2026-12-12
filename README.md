# Photo Travel Video

Turn your travel photos into a video of the journey. Watch a vehicle follow your
route on a map as photos appear where you took them, with a date timeline,
titles, and your choice of music.

## Watch the demo

[![Preview of the New York travel video](docs/assets/demo-preview.jpg)](examples/demo/output/travel.mp4?raw=true)

**[Watch or download the demo video](examples/demo/output/travel.mp4?raw=true)**

A 20-second trip through New York, told with 11 photos, subway and boat travel, and a
soundtrack. This video was rendered from the included [demo project](examples/demo).
Click the preview above to open the MP4.

## Make a video in your browser

The [website](web/README.md) guides you through choosing photos, adding music,
and creating a downloadable video. Photos stay on your device.
See [website setup](web/README.md) for local previews and GitHub Pages deployment.

## Try it yourself

You need **Python 3.10 or newer** and the **Cairo** graphics library.
On macOS with [Homebrew](https://brew.sh/):

```bash
brew install python@3.12 cairo
```

From the repository folder, set up the environment and run the included demo:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m photo_to_video run examples/demo
```

Open `examples/demo/output/travel.mp4` to see the result. The first run needs
internet access to download map tiles and may take a few minutes.
For Windows, Linux, or help with installation, see the
[setup and usage guide](docs/getting-started.md).

## Make your own travel video

1. **Create a trip** (replace `my-trip` with your trip name):

   ```bash
   python -m photo_to_video init projects/my-trip
   ```

2. **Add your photos** to `projects/my-trip/photos/`. Use at least two original
   photos with GPS locations and different capture times. Screenshots and some
   exports lose this information.
3. **Make it yours.** Open `projects/my-trip/config.json` to set the title,
   timezone, and optional music. Add a soundtrack to the trip's `music/` folder
   and set `music` to its path, such as `"music/song.mp3"`. Choose vehicles in
   `vehicles.json`: car, train, bullet train, subway, plane, boat, or bus.
   Follow the [project settings guide](docs/project-setup.md) for examples of both files.
4. **Check and render:**

   ```bash
   python -m photo_to_video check projects/my-trip
   python -m photo_to_video run projects/my-trip
   ```

Your video will be at `projects/my-trip/output/travel.mp4`.
Change the settings and render again to try a new look.

Photos are processed on your computer. Map tiles are downloaded from the selected
provider. Local trips in `projects/` are ignored by Git.

## Learn more

- [Project settings guide](docs/project-setup.md) — create a project and edit `config.json` and `vehicles.json`.
- [Setup and usage guide](docs/getting-started.md) — installation, walkthrough, and troubleshooting.
- [Configuration reference](docs/configuration.md) — music, camera styles, timing, and appearance.
- [Rendering reference](docs/rendering.md) — how routes and animation work.
- [Converter guide](docs/converters.md) — working with GPX and Timeline exports.
- [Third-party attribution](THIRD_PARTY_LICENSE.txt).
