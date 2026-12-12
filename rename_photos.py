"""Rename photos in one folder to 1.ext, 2.ext, ... in capture-time order."""

import argparse
from datetime import datetime
from pathlib import Path
import sys
from uuid import uuid4

from PIL import Image


def image_time(path):
    """Read local EXIF time, falling back to local file modification time."""
    with Image.open(path) as image:
        exif = image.getexif()
        # Capture timestamps commonly live in the nested Exif IFD.
        details = exif.get_ifd(0x8769) if 0x8769 in exif else {}
        for tag in (36867, 36868, 306):  # Original, digitized, general date/time.
            value = details.get(tag) or exif.get(tag)
            if isinstance(value, bytes):
                value = value.decode("ascii", errors="replace")
            if value:
                try:
                    return datetime.strptime(str(value).strip("\x00 "), "%Y:%m:%d %H:%M:%S")
                except ValueError:
                    pass
    return datetime.fromtimestamp(path.stat().st_mtime)


def rename_photos(folder, dry_run=False):
    folder = Path(folder).expanduser().resolve()
    if not folder.is_dir():
        raise ValueError(f"Not a directory: {folder}")

    extensions = Image.registered_extensions()
    photos = []
    for path in sorted(folder.iterdir()):
        if path.is_symlink() or not path.is_file() or path.suffix.lower() not in extensions:
            continue
        # Read all metadata before changing any filenames. Unreadable images
        # abort the operation rather than silently changing the numbering.
        photos.append((image_time(path), path))
    photos.sort(key=lambda item: (item[0], item[1].name))
    plan = [(path, folder / f"{index}{path.suffix}")
            for index, (_, path) in enumerate(photos, start=1)]
    sources = {source for source, _ in plan}
    for source, target in plan:
        if target.exists() and target not in sources:
            raise ValueError(f"Destination already exists: {target}")
        print(f"{source.name} -> {target.name}")

    if dry_run:
        return len(plan)

    # Stage every file before assigning final names so existing numbered
    # photos can safely exchange names. Track locations for rollback.
    locations = {source: source for source, _ in plan}
    try:
        for source, _ in plan:
            temporary = folder / f".rename-photos-{uuid4().hex}{source.suffix}"
            source.rename(temporary)
            locations[source] = temporary
        for source, target in plan:
            locations[source].rename(target)
            locations[source] = target
    except OSError:
        # Stage again before restoring, since some final names may now be
        # other photos' original names.
        for source, current in locations.items():
            temporary = folder / f".rename-photos-{uuid4().hex}{source.suffix}"
            current.rename(temporary)
            locations[source] = temporary
        for source, current in locations.items():
            current.rename(source)
        raise
    return len(plan)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Photo folder (not recursive).")
    parser.add_argument("--dry-run", action="store_true", help="Preview without renaming files.")
    args = parser.parse_args()
    try:
        count = rename_photos(args.folder, args.dry_run)
    except (OSError, ValueError, SyntaxError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    print(f"{'Would rename' if args.dry_run else 'Renamed'} {count} photos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
