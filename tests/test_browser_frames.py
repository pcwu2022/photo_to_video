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
