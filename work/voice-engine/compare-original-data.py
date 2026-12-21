"""Verify old wrapper data against the freshly built pinned engine data."""
import hashlib
import pathlib
import re
import sys

old_js, old_data, new_dir = map(pathlib.Path, sys.argv[1:])
assert hashlib.sha256(old_js.read_bytes()).hexdigest() == '6bab8f2f2cf25d65b596b87471cb17567a496012ee6ce649cfa88b284c1fb9f8'
data = old_data.read_bytes()
assert hashlib.sha256(data).hexdigest() == '6262621f3f8267fb61ef41fe7af75b8fe7e2315d6c9092afd29d7629bb21a60b'
entries = re.findall(r'filename:\s*(base|lang_dir|voices_dir)\s*\+\s*"([^"]+)"\s*,\s*start:\s*(\d+)\s*,\s*end:\s*(\d+)', old_js.read_text())
assert len(entries) == 333
for prefix, name, start, end in entries:
    relative = {'base': '', 'lang_dir': 'lang/', 'voices_dir': 'voices/'}[prefix] + name.lstrip('/')
    assert (new_dir / relative).read_bytes() == data[int(start):int(end)], relative
assert len(list(p for p in new_dir.rglob('*') if p.is_file())) == len(entries)
print('All 333 original language, voice and compiled pronunciation files match byte-for-byte.')
