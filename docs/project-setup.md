# Set up your trip

Run these commands from the repository folder with your Python environment
activated.

## Create a project

Replace `my-trip` with your trip name:

```bash
python -m photo_to_video init projects/my-trip
```

The command creates the folder and starter files for you:

```text
projects/my-trip/
├── config.json
├── vehicles.json
├── photos/
└── music/
```

Add your original, geotagged photos to `photos/`. You need at least two photos
with different capture times. Add an optional soundtrack to `music/`.
The command keeps existing files and refuses to replace an existing `config.json`.

## Configure config.json

This file controls the video's appearance, soundtrack, and output location.
You can edit the generated settings or replace them with this simple starting point:

```json
{
  "photos": "photos",
  "vehicles": "vehicles.json",
  "output": "output/travel.mp4",
  "timezone": "America/New_York",
  "title": "MY TRIP",
  "subtitle": "DECEMBER 2026",
  "music": null,
  "music_timing": "video",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "camera": "fly",
  "show_photos": true,
  "show_timeline": true,
  "photo_size": 0.15
}
```

| Setting | How to use it |
| --- | --- |
| `photos` | Folder containing your photos. Subfolders are included. |
| `vehicles` | File containing the vehicle choices described below. |
| `output` | Where to save the MP4, inside this project. |
| `timezone` | Timezone where the photos were taken, such as `America/New_York` or `Asia/Tokyo`. Used when capture offsets are missing and for the displayed timeline. |
| `title`, `subtitle` | Text on the opening and closing cards. Set `title` to `""` to hide the cards. |
| `music` | `null` for silence, or a soundtrack path such as `"music/song.mp3"`. |
| `music_timing` | `"video"` loops or trims the song to the video. `"music"` adjusts the whole video's length to match the song and requires a music file. |
| `width`, `height`, `fps` | Video resolution and frame rate. Try `640`, `360`, and `10` for a quicker preview. |
| `camera` | `"fly"` follows the route and changes zoom; `"follow"` follows at a fixed journey zoom; `"fixed"` shows the whole route. |
| `show_photos`, `show_timeline` | Use `true` to show these elements or `false` to hide them. |
| `photo_size` | Photo diameter as a fraction of the video width at the closest planned zoom. `0.15` means 15%. |

Paths start from the project folder. For example, `"music/song.mp3"` refers to
`projects/my-trip/music/song.mp3`. Use double quotes, lowercase
`true`/`false`/`null`, and no comments or trailing commas. Omitted settings use
defaults. The [configuration reference](configuration.md) lists every option.

## Configure vehicles.json

Choose a vehicle for the whole trip, then optionally change it for parts of the
journey. For example, use a subway except when arriving at photos 5 through 8:

```json
{
  "default_icon": "subway",
  "icons": {},
  "ranges": [
    {"start": 5, "end": 8, "icon": "boat"}
  ]
}
```

| Field | How to use it |
| --- | --- |
| `default_icon` | Vehicle for photos outside any range. This overrides `vehicle` in `config.json`. |
| `icons` | Leave as `{}` to use the built-in artwork, or add your own named icons. |
| `ranges` | Vehicle changes, with a starting photo number, ending photo number, and icon name. Use `[]` for one vehicle throughout. |

Available built-in names are `car`, `train`, `bullet_train`, `subway`, `plane`,
`boat`, and `bus`.

Photo numbers start at **1** and follow natural filename order: `2.jpg` comes
before `10.jpg`. They are assigned before photos are checked for metadata or
sorted by capture time, so skipped photos still occupy numbers. Run `check`
and inspect `output/travel.photo-index.json` to find the correct numbers.

Ranges include both endpoints. A travel leg uses the vehicle selected for its
**destination photo**. If ranges overlap, the last matching range wins.
Recheck the numbers after adding or renaming photos.

### Optional: your own vehicle artwork

Put an SVG or raster image in the project, then give it a name in `icons`:

```json
{
  "default_icon": "bicycle",
  "icons": {
    "bicycle": "icons/bicycle.png"
  },
  "ranges": []
}
```

This example needs an actual file at `projects/my-trip/icons/bicycle.png`.
Use artwork facing up with a transparent background. Custom names must differ
from the built-in names. You can use custom names in ranges too.

## Check and render

After adding photos and editing your settings:

```bash
python -m photo_to_video check projects/my-trip
python -m photo_to_video run projects/my-trip
```

Open `projects/my-trip/output/travel.mp4` to watch the result. Edit either JSON
file and run again to update the video. Rendering replaces the previous output.
Geographic maps need internet access for tiles that are not already cached.

For installation help and troubleshooting, see the
[setup and usage guide](getting-started.md).
