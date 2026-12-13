from pathlib import Path
import re
from xml.etree import ElementTree

body = Path('README.md').read_text()
assert 'MALZ OFFICIAL' in body
for source in re.findall(r'src="([^"]+)"', body):
    if not source.startswith('https://'):
        assert Path(source).is_file(), source
for art in Path('assets').glob('*.svg'):
    assert ElementTree.parse(art).getroot().tag.endswith('svg')
print('Profile assets verified')
