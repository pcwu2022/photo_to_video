"""The browser consumes the Python renderer without starting native encoders."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from photo_to_video.video.photos_to_video import render_frames
from photo_to_video.video.travel_route import Route, demo_route


class BrowserFrameChecks(unittest.TestCase):
    def test_stream_fits_music_and_never_starts_ffmpeg(self):
        with tempfile.TemporaryDirectory() as directory:
            stream = render_frames(
                Route(demo_route()), Path(directory) / 'unused.mp4',
                size=(320, 240), fps=10, duration=1, cache=Path(directory) / 'cache',
                offline=True, plain=True, camera='fly', camera_seconds=.6,
                vehicle='subway', icon_path=None, trail=True, encoder='webcodecs',
                provider='esri', min_speed_mps=0, show_photos=False,
                overview_seconds=.3, overview_hold=.4, popup_seconds=.4,
                music='browser-audio', music_timing='music', music_seconds=1.3,
                title='My trip', subtitle='A memory')
            count = 0
            with patch('subprocess.Popen', side_effect=AssertionError('Native encoder called')):
                while True:
                    try:
                        frame = next(stream)
                    except StopIteration as done:
                        report = done.value
                        break
                    self.assertEqual(frame.size, (320, 240))
                    self.assertEqual(frame.mode, 'RGB')
                    count += 1
            self.assertEqual(count, 13)
            self.assertEqual(report['frames'], count)
            self.assertEqual(report['seconds'], 1.3)
            self.assertEqual(report['encoder'], 'webcodecs')
            self.assertFalse((Path(directory) / 'unused.mp4').exists())


class BrowserSettingsChecks(unittest.TestCase):
    def setUp(self):
        import json
        import runpy
        from photo_to_video.video import video_map

        root = Path(__file__).resolve().parents[1]
        self.defaults = json.loads((root / 'examples/demo/config.json').read_text())
        # Loading the browser adapter must not replace native map I/O in other tests.
        with patch.object(video_map, 'fetch_tile'):
            namespace = runpy.run_path(str(root / 'web/browser.py'))
        self.prepare = namespace['prepare']

    def prepare_route(self, settings):
        import json
        from datetime import datetime, timedelta, timezone
        from unittest.mock import Mock
        from photo_to_video.video.travel_route import Photo

        start = datetime(2026, 10, 12, 12, tzinfo=timezone.utc)
        photos = [Photo(start + timedelta(seconds=seconds), 40.7 + i * .01, -74,
                        f'{i}.jpg') for i, seconds in enumerate((0, 300, 1500))]
        render = Mock()
        with patch.dict(self.prepare.__globals__, {
                'scan_photos': lambda *args: (photos, []), 'render_frames': render}), \
                patch.object(Path, 'read_text', return_value=json.dumps(self.defaults)):
            self.prepare(json.dumps(settings), 20)
        self.render_options = render.call_args.kwargs
        return render.call_args.args[0]

    def test_compression_default_and_choices_affect_relative_travel_time(self):
        default = self.prepare_route({})
        self.assertEqual(default.timing, 'compressed')
        self.assertEqual(self.render_options['min_speed_mps'], 0)
        ratios = []
        for value in (.3, .5, .8, 1.0):
            route = self.prepare_route({'compression': value})
            ratios.append(route.segments[1][4] / route.segments[0][4])
        self.assertEqual(ratios, sorted(ratios))
        self.assertLess(ratios[0], ratios[-1])
        self.assertAlmostEqual(default.segments[1][4] / default.segments[0][4], ratios[1])

    def test_unlisted_or_invalid_compression_is_rejected(self):
        for value in (0, .7, 2, True, '0.5', None):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'time compression'):
                self.prepare_route({'compression': value})

    def test_compression_changes_rendered_arrivals_while_music_length_stays_fixed(self):
        arrivals = []
        with tempfile.TemporaryDirectory() as directory:
            for compression in (.3, 1.0):
                route = self.prepare_route({'compression': compression})
                options = dict(self.render_options)
                options.update(size=(320, 240), fps=10, duration=3, plain=True,
                               cache=Path(directory), offline=True, show_photos=False,
                               title='', show_timeline=False, music_seconds=3,
                               overview_seconds=.3, overview_hold=.4, popup_seconds=.4,
                               short_pause=0, long_pause=0)
                stream = render_frames(route, '/unused.mp4', **options)
                count = 0
                while True:
                    try:
                        next(stream)
                        count += 1
                    except StopIteration as done:
                        report = done.value
                        break
                self.assertEqual(count, 30)
                arrivals.append(report['photo_events'][1]['video_seconds'])
        self.assertNotAlmostEqual(arrivals[0], arrivals[1])
