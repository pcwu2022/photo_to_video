"""Browser I/O adapter; route planning and frame drawing use the shared renderer."""
import json
import math
from pathlib import Path
import shutil

from PIL import Image
from photo_to_video.video import video_map
from photo_to_video.video.photos_to_video import render_frames
from photo_to_video.video.travel_route import Route, scan_photos
from photo_to_video.video.vehicle_config import VehicleConfig, BUILT_INS


def browser_tile(x, y, zoom, cache, offline, provider):
    # Synchronous XHR is supported inside a dedicated worker, away from the UI.
    # The normal renderer requests each tile once and retains the bounded atlas.
    from js import fetchMapTile
    path = Path(cache) / str(zoom) / str(x) / f'{y}.png'
    if not path.exists():
        data = fetchMapTile(video_map.ESRI_URL.format(z=zoom, x=x, y=y))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(bytes(data.to_py()))
    with Image.open(path) as image:
        if image.size != (256, 256):
            raise ValueError('The map provider returned an invalid tile. Please try again.')
        return image.convert('RGB')


video_map.fetch_tile = browser_tile


def prepare(settings_json, music_seconds):
    settings = json.loads(settings_json)
    defaults = json.loads(Path('/app/defaults.json').read_text())
    vehicle = settings.get('vehicle', defaults['vehicle'])
    photo_size = float(settings.get('photo_size', defaults['photo_size']))
    compression = settings.get('compression', 0.5)
    if type(compression) not in (int, float) or compression not in (0.3, 0.5, 0.8, 1.0):
        raise ValueError('Choose a time compression of 0.3, 0.5, 0.8, or 1.0.')
    if vehicle not in BUILT_INS or not 0.08 <= photo_size <= 0.30:
        raise ValueError('Choose a listed vehicle and a photo size from 8% to 30%.')
    if not math.isfinite(music_seconds) or not 1 <= music_seconds <= 180:
        raise ValueError('Choose music between 1 second and 3 minutes long.')
    title = settings.get('title', '').strip() or defaults['title']
    subtitle = settings.get('subtitle', '').strip() or defaults['subtitle']
    if len(title) > 80 or len(subtitle) > 100:
        raise ValueError('Please shorten the title or subtitle.')
    timezone = settings.get('timezone', defaults['timezone'])
    photos, issues = scan_photos('/project/photos', timezone)
    if len(photos) < 2:
        reasons = '; '.join(f"{Path(i['path']).name}: {i['reason']}" for i in issues[:3])
        raise ValueError('At least two usable photos are needed. Use original photos with GPS and capture times. ' + reasons)
    route = Route(photos, compression=compression,
                  real_seconds_per_video_second=defaults['time_scale'],
                  min_segment=defaults['min_segment'], max_segment=defaults['max_segment'],
                  max_speed_kmh=defaults['max_speed_kmh'], gap_hours=defaults['gap_hours'],
                  timing='compressed', turn_radius_m=defaults['turn_radius_m'],
                  curve_limit_km=defaults['flight_km'],
                  subtract_sleep=bool(settings.get('sleep_adjustment', defaults['sleep_adjustment'])),
                  sleep_timezone=timezone, sleep_distance_km=defaults['sleep_distance_km'])
    count = len(route.events)
    metadata = {'accepted': count, 'skipped': len(issues),
                'issues': [{'name': Path(i['path']).name, 'reason': i['reason']} for i in issues],
                'frames': max(2, round(music_seconds * defaults['fps'])),
                'fps': defaults['fps'], 'width': defaults['width'], 'height': defaults['height']}
    options = {key: defaults[key] for key in (
        'fps', 'duration', 'camera', 'camera_seconds', 'trail', 'popup_seconds',
        'show_photos', 'local_span_km', 'flight_km', 'max_tiles', 'long_pause',
        'short_pause', 'city_km', 'overview_seconds', 'overview_hold', 'min_speed_mps',
        'max_screen_speed_px', 'max_zoom_rate', 'photo_animation_seconds', 'show_timeline')}
    # The demo's minimum-speed floor would override capture-gap pacing on short trips.
    options.update(size=(defaults['width'], defaults['height']), duration=defaults['duration'] or 90,
                   min_speed_mps=0,
                   cache=Path('/tiles'), offline=False, plain=False, vehicle=vehicle,
                   icon_path=None, encoder='webcodecs', provider=defaults['map_provider'],
                   config=VehicleConfig(default=vehicle), photo_size=photo_size,
                   music='browser-audio', music_timing='music', music_seconds=music_seconds,
                   title=title, subtitle=subtitle, display_timezone=timezone,
                   line_color=settings.get('line_color', defaults['line_color']))
    global stream
    stream = render_frames(route, '/project/travel.mp4', **options)
    return json.dumps(metadata)


def next_frame():
    try:
        frame = next(stream)
        return frame.convert('RGBA').tobytes()
    except StopIteration:
        return None


def reset_project():
    if 'stream' in globals():
        stream.close()
    shutil.rmtree('/project', ignore_errors=True)
    Path('/project/photos').mkdir(parents=True)
