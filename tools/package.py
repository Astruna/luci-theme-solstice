#!/usr/bin/env python3
"""Build standalone file overlay tarball (and optional GitHub release metadata) for luci-theme-solstice."""
import argparse
import hashlib
import json
import re
import tarfile
from pathlib import Path

base = Path(__file__).resolve().parents[1]
makefile = (base / 'Makefile').read_text(encoding='utf-8')
m = re.search(r'^PKG_VERSION:=([^\s]+)', makefile, re.MULTILINE)
version = m.group(1) if m else '0.1.0'

# Keep root/usr/share/solstice/version in sync with Makefile PKG_VERSION
ver_file = base / 'root/usr/share/solstice/version'
ver_file.parent.mkdir(parents=True, exist_ok=True)
if not ver_file.exists() or ver_file.read_text(encoding='utf-8').strip() != version:
    ver_file.write_text(version + '\n', encoding='utf-8')

parser = argparse.ArgumentParser(description='Package luci-theme-solstice overlay tarball.')
parser.add_argument('--release-meta', action='store_true', help='Also generate dist/SHA256SUMS and dist/latest.json')
parser.add_argument('--notes', default='', help='Release notes string for latest.json')
args = parser.parse_args()

dist = base / 'dist'
dist.mkdir(exist_ok=True)
target = dist / f'luci-theme-solstice-{version}.tar.gz'

mappings = [
    ('htdocs', 'www'),
    ('ucode', 'usr/share/ucode/luci'),
    ('root', ''),
]

EXEC_PREFIXES = (
    'etc/uci-defaults/',
    'usr/libexec/solstice/',
)

with tarfile.open(target, 'w:gz', format=tarfile.USTAR_FORMAT) as out:
    for src, dst in mappings:
        root = base / src
        if not root.exists():
            continue
        for path in sorted(root.rglob('*')):
            if not path.is_file() or path.name.startswith('.'):
                continue
            assert not path.is_symlink()
            rel = str(Path(dst) / path.relative_to(root)) if dst else str(path.relative_to(root))
            info = tarfile.TarInfo(rel)
            is_exec = any(rel.startswith(p) for p in EXEC_PREFIXES)
            info.mode = 0o755 if is_exec else 0o644
            st = path.stat()
            info.size = st.st_size
            info.mtime = int(st.st_mtime)
            with path.open('rb') as data:
                out.addfile(info, data)

print(target)

if args.release_meta:
    def sha256_of(p: Path) -> str:
        h = hashlib.sha256()
        with p.open('rb') as f:
            for chunk in iter(lambda: f.read(65536), b''):
                h.update(chunk)
        return h.hexdigest()

    assets = {}
    sums = []
    for ext, key in (('.ipk', 'ipk'), ('.apk', 'apk'), ('.tar.gz', 'tar')):
        matches = sorted(dist.glob(f'luci-theme-solstice*{version}*{ext}'))
        if matches:
            p = matches[0]
            digest = sha256_of(p)
            assets[key] = {'name': p.name, 'sha256': digest}
            sums.append(f'{digest}  {p.name}')

    (dist / 'SHA256SUMS').write_text('\n'.join(sums) + ('\n' if sums else ''), encoding='utf-8')
    meta = {
        'version': version,
        'tag': f'v{version}',
        'repo': 'Astruna/luci-theme-solstice',
        'notes': args.notes,
        'assets': assets,
    }
    (dist / 'latest.json').write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(dist / 'latest.json')
