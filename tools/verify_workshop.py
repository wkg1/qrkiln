"""Verify a workshop.zip in memory. Use the same dependencies as verify_samples.py."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from verify_samples import Example, fitz, Image, np, check_plaintext, check_svg, project, read_stl, scan, zxingcpp


def check(path):
    result = {}
    with ZipFile(path) as z:
        names = z.namelist()
        assert len(names) == len(set(names))
        assert not any('..' in n or '\\' in n or n.startswith('/') for n in names)
        assert sum(e.file_size for e in z.infolist()) < 32_000_000
        assert not z.testzip()

        def data(name):
            return z.read('workshop/' + name)

        def codes(pic, name, expected, ordered=False):
            items = zxingcpp.read_barcodes(pic, formats=zxingcpp.BarcodeFormat.QRCode, try_invert=False)
            actual = [i.bytes for i in items if i.valid]
            assert sorted(actual) == sorted(expected), (name, len(actual), len(expected))
            if ordered:
                # The cut plate is 220 mm square. Check QR centers against the
                # expected five columns and four rows, from the lower left.
                for item in items:
                    row, col = divmod(expected.index(item.bytes), 5)
                    pos = item.position
                    x = (pos.top_left.x + pos.bottom_right.x) * 110 / pic.shape[1]
                    y = 220 - (pos.top_left.y + pos.bottom_right.y) * 110 / pic.shape[0]
                    assert abs(x - (24 + col * 43)) < 0.5, name
                    assert abs(y - (32.2 + row * 51.2)) < 0.5, name
            result[name] = len(actual)

        sample = b'WIFI:T:WPA;S:Example Guest;P:example-only;;'
        guest = Example('arch',68,103.428,hashlib.sha256(sample).hexdigest())
        for suffix in ('stl', 'jpg', 'svg', 'pdf'):
            check_plaintext(data('guest.' + suffix), [sample])
        mesh = read_stl(data('guest.stl'), guest)
        view = project(mesh, guest, 3.0)
        scan(view, [guest])
        result['guest.stl'] = 1
        check_svg(data('guest.svg'), guest, view)
        result['guest.svg'] = 1

        inventory = [f'BIN-{i:03d}'.encode() for i in range(1, 21)]
        rows = list(csv.DictReader(io.StringIO(data('inventory.csv').decode('utf-8-sig'))))
        assert [row['payload'].encode() for row in rows] == inventory
        assert [row['label'] for row in rows] == [f'BIN {i:03d}' for i in range(1, 21)]
        tables = [f'https://example.com/menu?t={i:02d}'.encode() for i in range(1,13)]
        for name, target in [('guest.jpg', [sample]), ('inventory.jpg', inventory[:1]),
                             ('wide-1.png', tables[:8]), ('wide-2.png', tables[8:]),
                             ('table-01.jpg', tables[:1]), ('plate.png', tables)]:
            with Image.open(io.BytesIO(data(name))) as img:
                codes(img, name, target)
        cut = data('inventory-cut.svg')
        assert len(ET.fromstring(cut)) == 20
        with fitz.open(stream=cut, filetype='svg') as doc:
            assert np.allclose([doc[0].rect.width, doc[0].rect.height], [220*72/25.4]*2, atol=0.02)
            pic = doc[0].get_pixmap(dpi=240, colorspace=fitz.csGRAY)
            codes(np.frombuffer(pic.samples,dtype=np.uint8).reshape(pic.height,pic.width),
                  'inventory-cut.svg', inventory, ordered=True)
        for name, target in [('guest.pdf', [sample]), ('inventory.pdf', inventory),
                              ('actual-size.pdf', tables), ('sample-proof-zh.pdf', tables),
                              ('sample-proof-en.pdf', tables)]:
            for dpi in (120, 240, 360):
                with fitz.open(stream=data(name), filetype='pdf') as doc:
                    assert not doc.is_repaired and not doc.embfile_count()
                    recovered = []
                    for page in doc:
                        if name.startswith('sample-proof-'):
                            amounts = (['CNY 6.40', 'CNY 8.00', 'CNY 84.80'] if name.endswith('zh.pdf')
                                       else ['USD 2.98', 'USD 6.00', 'USD 41.76'])
                            assert page.get_text().splitlines() == amounts, name
                            assert not page.get_links() and not page.first_annot, name
                        pic = page.get_pixmap(dpi=dpi, colorspace=fitz.csGRAY)
                        image = np.frombuffer(pic.samples, dtype=np.uint8).reshape(pic.height,pic.width)
                        recovered.extend(i.bytes for i in zxingcpp.read_barcodes(image) if i.valid)
                    assert sorted(recovered) == sorted(target), (name, dpi, len(recovered))
                    result[f'{name}-{dpi}'] = len(recovered)
        return {'files':len(names),'qr_decodes':sum(result.values()),'reads':result}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workshop', type=Path, help='Path to QRKiln workshop ZIP')
    args = parser.parse_args()
    if not __debug__:
        parser.error('Run without Python optimization to keep all assertions enabled.')
    print(json.dumps(check(args.workshop), indent=2))
