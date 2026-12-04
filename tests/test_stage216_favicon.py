"""The launchers embed the same offline icon assets, with raster fallbacks."""
import base64
import struct
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
EXPECTED = [('image/png','16x16','favicon-16.png'), ('image/png','32x32','favicon-32.png'), ('image/svg+xml','any','favicon.svg')]
class HeadIcons(HTMLParser):
    def __init__(self, path):
        super().__init__(); self.icons=[]
        self.feed(path.read_text('utf-8').split('</head>',1)[0])
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=='link' and a.get('rel')=='icon': self.icons.append(a)
class FaviconTests(unittest.TestCase):
    def test_each_launcher_and_template_embeds_exact_assets(self):
        for file in ('index.html','dev.html','tools/index-template.html'):
            with self.subTest(file=file):
                icons=HeadIcons(ROOT/file).icons
                self.assertEqual(len(icons),len(EXPECTED))
                for link,(mime,size,name) in zip(icons,EXPECTED):
                    self.assertEqual((link['type'],link['sizes']),(mime,size))
                    prefix=f'data:{mime};base64,'
                    self.assertTrue(link['href'].startswith(prefix))
                    self.assertEqual(base64.b64decode(link['href'][len(prefix):],validate=True),(ROOT/'assets'/name).read_bytes())
    def test_raster_dimensions(self):
        for size in (16,32):
            data=(ROOT/f'assets/favicon-{size}.png').read_bytes()
            self.assertEqual(data[:8],b'\x89PNG\r\n\x1a\n')
            self.assertEqual(struct.unpack('>II',data[16:24]),(size,size))
    def test_svg_is_standalone_vector(self):
        root=ET.parse(ROOT/'assets/favicon.svg').getroot()
        self.assertEqual(root.tag,'{http://www.w3.org/2000/svg}svg')
        self.assertEqual(root.attrib['viewBox'],'0 0 64 64')
        for element in root.iter():
            self.assertIn(element.tag.split('}')[-1], ('svg','rect','path'))
            self.assertFalse(any('href' in key or key.startswith('on') for key in element.attrib))
if __name__=='__main__': unittest.main()
