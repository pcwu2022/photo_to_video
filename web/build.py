"""Bundle the existing Python renderer and public demo assets for static hosting."""
from pathlib import Path
import io
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'web' / 'assets'


def build():
    # Import here so the renderer's Homebrew Cairo discovery runs first on macOS.
    from photo_to_video.video.vehicle_icons import vehicle_icon
    DEST.mkdir(parents=True, exist_ok=True)
    package = ROOT / 'photo_to_video'
    with zipfile.ZipFile(DEST / 'renderer.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(package.rglob('*')):
            if path.is_file() and path.suffix in {'.py', '.otf', '.txt'}:
                archive.write(path, path.relative_to(ROOT))
        for path in sorted((package / 'assets/icons').glob('*.svg')):
            image = vehicle_icon(path.stem)
            buffer = io.BytesIO()
            image.save(buffer, format='PNG')
            archive.writestr(str(path.relative_to(ROOT).with_suffix('.png')), buffer.getvalue())
        archive.write(ROOT / 'examples/demo/config.json', 'defaults.json')
    for source, name in [
        ('examples/demo/music/music.mp3', 'default-music.mp3'),
        ('examples/demo/output/travel.mp4', 'demo.mp4'),
        ('docs/assets/demo-preview.jpg', 'demo-preview.jpg'),
        ('THIRD_PARTY_LICENSE.txt', 'THIRD_PARTY_LICENSE.txt'),
        ('photo_to_video/assets/fonts/InterDisplay-Medium.otf', 'InterDisplay-Medium.otf'),
    ]:
        shutil.copyfile(ROOT / source, DEST / name)
    shutil.copytree(ROOT / 'examples/demo/photos', DEST / 'demo-photos', dirs_exist_ok=True)
    (DEST / 'demo-photos.json').write_text(__import__('json').dumps(
        sorted(p.name for p in (ROOT / 'examples/demo/photos').glob('*.jpg'))))
    print(f'Static assets built in {DEST}')


if __name__ == '__main__':
    import sys
    sys.path.insert(0, str(ROOT))
    build()
