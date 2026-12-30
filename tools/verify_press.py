"""Offline acceptance check for a QRKiln Press ZIP and its original url,label CSV.

Run python -B tools/verify_press.py sample.zip original.csv with the packages
from tools/requirements-qa.txt. Nothing is extracted, written or fetched.
This checks digital artwork. It cannot verify a printed copy or a destination.
"""

import csv
import io
import json
import math
import re
import struct
import sys
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

try:
    import numpy as np
    import pymupdf as fitz
    from PIL import Image
    try:
        import zxingcpp
    except ImportError:
        # Optional workspace-local wheels when running the source release checks.
        sys.path.append(str(Path(__file__).resolve().parents[2] / 'qa' / 'pydeps'))
        import zxingcpp
except ImportError:
    print(json.dumps({'ok': False, 'error': 'Missing packages from tools/requirements-qa.txt'}))
    sys.exit(2)

PT = 72 / 25.4
INDEX = 'row,name,label,url,png,svg'
REPORT = ('row,name,version,level,side_mm,module_mm,modules,quiet_modules,pixels,ppi,'
          'svg_read,png_read,first_row,link_check')
STEM = re.compile(r'([A-Za-z][A-Za-z0-9_-]{0,15})-([0-9]{3,4})')


class Failed(Exception):
    """Only fixed diagnostics and row numbers may reach the output."""


def require(condition, message):
    if not condition:
        raise Failed(message)


@contextmanager
def checking(stage, row):
    try:
        yield
    except Exception as error:
        reason = str(error) if isinstance(error, Failed) else 'invalid data'
        raise Failed(f'{stage} row {row}: {reason}') from None


def table(data, header):
    source = io.StringIO(data.decode('utf-8-sig'), newline='')
    reader = csv.reader(source, strict=True)
    require(next(reader, None) == header.split(','), 'CSV header mismatch')
    rows = [line for line in reader if line]
    require(1 <= len(rows) <= 100 and all(len(r) == header.count(',') + 1 for r in rows),
            'Invalid CSV row or column count')
    return rows


@dataclass(frozen=True)
class Grid:
    version: int
    level: str
    side: float
    pixels: int

    @property
    def total(self):
        return 17 + 4 * self.version + 8

    @property
    def pitch(self):
        return self.side / self.total

    def validate(self, row):
        require(1 <= self.version <= 40 and self.level in ('M', 'Q', 'H'), 'QR version or level')
        require(12 <= self.side <= 60 and (self.side * 10).is_integer(), 'Side length')
        valid = [math.ceil(round(self.side * 10) * dpi / (254 * self.total)) * self.total
                 for dpi in (300, 600)]
        require(self.pixels in valid, 'Pixels per module')
        require(row[6:8] == [str(self.total - 8), '4'], 'Module count or quiet zone')
        require(abs(float(row[5]) - self.pitch) <= 0.000000501, 'Module pitch')
        require(abs(float(row[9]) - self.pixels * 25.4 / self.side) <= 0.005001, 'PPI')
        require(row[10:12] == ['MATCH', 'MATCH'] and row[13] == 'NOT_VISITED', 'Readback flags')


def decode(image, expected, grid):
    # A small original PNG can have fewer than three pixels per module.
    # Enlarge only by integer replication. Never re-encode the original URL.
    factor = math.ceil(5 * grid.total / image.shape[0])
    if factor > 1:
        image = image.repeat(factor, axis=0).repeat(factor, axis=1)
    code = zxingcpp.read_barcode(np.ascontiguousarray(image), formats=zxingcpp.BarcodeFormat.QRCode,
                                 try_invert=False, try_downscale=False, is_pure=True)
    require(code and code.valid, 'Unreadable QR')
    require(code.bytes == expected.encode('utf-8'), 'QR bytes differ')
    require(code.rotation == 0 and code.ec_level == grid.level and
            int(code.extra['Version']) == grid.version, 'QR orientation, version or level')


def modules(image, grid, scale, border=0):
    # Check whole modules in PNG and exclude only the antialiased edge in vectors.
    n = grid.total
    squares = image.reshape(n, scale, n, scale)
    core = squares[:, border:scale-border, :, border:scale-border]
    dark = core[:, 0, :, 0] < 128
    require(np.all(core == np.where(dark, 0, 255)[:, None, :, None]), 'Nonuniform module')
    y, x = np.nonzero(dark)
    require(len(x) and x.min() == y.min() == 4 and x.max() == y.max() == n - 5,
            'Expected four white modules on each edge')
    return dark


def png(data, expected, grid):
    with Image.open(io.BytesIO(data)) as im:
        require(im.format == 'PNG' and im.size == (grid.pixels, grid.pixels) and im.mode == '1'
                and 'transparency' not in im.info, 'Expected an opaque one-bit square PNG')
        im.verify()
    # Read the original pHYs integers, including unit, without DPI rounding.
    offset, density = 8, []
    while offset < len(data):
        length, kind = struct.unpack_from('>I4s', data, offset)
        if kind == b'pHYs':
            density.append(data[offset+8:offset+8+length])
        offset += length + 12
    tenth = round(grid.side * 10)
    ppm = (grid.pixels * 20000 + tenth) // (2 * tenth)
    require(density == [struct.pack('>IIB', ppm, ppm, 1)], 'Incorrect pHYs')
    with Image.open(io.BytesIO(data)) as im:
        image = np.asarray(im.convert('L'))
    matrix = modules(image, grid, grid.pixels // grid.total)
    decode(image, expected, grid)
    return matrix


def vector(page, box, expected, grid, reference):
    require(abs(box.width - grid.side * PT) < 0.01 and abs(box.height - grid.side * PT) < 0.01,
            'Wrong physical size')
    # Resolve a single symbol at eight pixels/module regardless of its printed size.
    size = 8 * grid.total
    transform = fitz.Matrix(size / box.width, size / box.height).pretranslate(-box.x0, -box.y0)
    pix = page.get_pixmap(matrix=transform, clip=box, colorspace=fitz.csGRAY, alpha=False)
    image = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width)
    image = image[-pix.y:size-pix.y, -pix.x:size-pix.x]
    require(image.shape == (size, size), 'Clipped QR')
    require(np.array_equal(modules(image, grid, 8, 1), reference), 'Artwork differs from PNG')
    decode(image, expected, grid)


def svg(data, expected, grid, reference):
    root = ET.fromstring(data)
    ns = '{http://www.w3.org/2000/svg}'
    require([e.tag for e in root.iter()] == [ns + t for t in ('svg', 'rect', 'path')],
            'Unexpected SVG elements')
    require(root.get('viewBox') == f'0 0 {grid.total} {grid.total}' and
            all(root.get(k, '').endswith('mm') and float(root.get(k)[:-2]) == grid.side
                for k in ('width', 'height')), 'SVG dimensions')
    require(root[0].get('fill') == '#fff' and root[1].get('fill') == '#000' and
            all(root[0].get(k) == str(grid.total) for k in ('width', 'height')), 'SVG colors')
    with fitz.open(stream=data, filetype='svg') as doc:
        page = doc[0]
        vector(page, page.rect, expected, grid, reference)


def proof(data, index, grid, references):
    checked = 0
    with fitz.open(stream=data, filetype='pdf') as doc:
        require(not doc.is_repaired and 1 <= len(doc) <= len(index), 'Damaged or empty PDF')
        for page in doc:
            text = page.get_text()
            require(not page.get_links() and not re.search(r'https?://', text, re.I),
                    'Unexpected PDF link or visible URL')
            drawings = page.get_drawings()
            require(any(d['type'] == 's' and abs(d['rect'].width - 20 * PT) < 0.01
                        and d['rect'].height < 0.01 for d in drawings), 'Missing 20 mm ruler')
            # Find white symbol backgrounds independently of the generator's layout.
            # Sort by paper coordinates, never by drawing order or decoded payload.
            boxes = [d['rect'] for d in drawings if d['fill'] == (1, 1, 1)
                     and d['rect'].width > 10 * PT and abs(d['rect'].width - d['rect'].height) < 0.01]
            boxes.sort(key=lambda b: (round(b.y0, 2), b.x0))
            names = [w for w in page.get_text('words') if STEM.fullmatch(w[4])]
            require(boxes and len(names) == len(boxes), 'PDF filename or symbol count')
            first, last = checked + 1, checked + len(boxes)
            span = str(first) if first == last else f'{first}-{last}'
            require(f'{span} / {len(index)}' in text.splitlines(), 'PDF range or total mismatch')
            # A stray black symbol may lack its white background and filename.
            ink = [d['rect'] for d in drawings if d['fill'] == (0, 0, 0) and
                   len(d['items']) >= 7 and all(i[0] == 're' for i in d['items'])]
            require(len(ink) == len(boxes), 'PDF symbol count mismatch')
            for box in boxes:
                with checking('PDF', checked + 1):
                    require(checked < len(index) and page.rect.contains(box), 'Unexpected symbol')
                    margin = 4 * grid.pitch * PT
                    inner = box + (margin, margin, -margin, -margin)
                    require(any(np.allclose(tuple(r), tuple(inner), rtol=0, atol=0.01) for r in ink),
                            'Incorrect PDF ink bounds or quiet zone')
                    name, url = index[checked][1], index[checked][3]
                    labels = [w for w in names if w[4] == name]
                    require(len(labels) == 1 and 0 <= labels[0][1] - box.y1 < 10 * PT and
                            box.x0 < (labels[0][0] + labels[0][2]) / 2 < box.x1, 'Filename or order')
                    vector(page, box, url, grid, references[checked])
                checked += 1
        require(checked == len(index), 'Incomplete PDF')
        return len(doc)


def check(archive, original):
    fitz.TOOLS.mupdf_display_errors(False)
    fitz.TOOLS.mupdf_display_warnings(False)
    rows = table(Path(original).read_bytes(), 'url,label')
    with ZipFile(archive) as z:
        files = z.namelist()
        require(len(files) == len({n.casefold() for n in files}) and
                all(not n.startswith('/') and '\\' not in n and '..' not in n.split('/') for n in files),
                'Invalid ZIP paths')
        require(sum(f.file_size for f in z.infolist()) <= 128 * 1024 * 1024 and not z.testzip(),
                'Oversized or damaged ZIP')
        require({'index.csv', 'report.csv', 'README.txt', 'proof.pdf'} <= set(files) and
                z.read('README.txt').strip(), 'Required ZIP file missing')
        raw = z.read('index.csv')
        require(raw.startswith(b'\xef\xbb\xbf'), 'Missing index BOM')
        index = table(raw, INDEX)
        report = table(z.read('report.csv'), REPORT)
        require(len(rows) == len(index) == len(report), 'CSV lengths differ')
        first, artwork, references = {}, set(), []
        for number, ((url, label), item, result) in enumerate(zip(rows, index, report), 1):
            with checking('Index', number):
                stem = item[1]
                match = STEM.fullmatch(stem)
                require(match and url, 'Invalid name or empty URL')
                if number == 1:
                    prefix, start = match.groups()
                require(stem == f'{prefix}-{int(start)+number-1:0{len(start)}d}', 'Filename sequence')
                p, s = f'PNG/{stem}.png', f'SVG/{stem}.svg'
                require(item == [str(number), stem, label, url, p, s], 'Original CSV mismatch')
                require(p in files and s in files, 'Missing graphic')
                artwork.update((p, s))
            with checking('Report', number):
                require(result[:2] == item[:2] and result[12] == first.get(url, ''), 'Row or repeat link')
                first.setdefault(url, str(number))
                current = Grid(int(result[2]), result[3], float(result[4]), int(result[8]))
                if number == 1:
                    grid = current
                require(current == grid, 'Inconsistent grid')
                grid.validate(result)
            with checking('PNG', number):
                reference = png(z.read(p), url, grid)
            with checking('SVG', number):
                svg(z.read(s), url, grid, reference)
            references.append(reference)
        require(artwork == {n for n in files if n.startswith(('PNG/', 'SVG/'))
                            and n.lower().endswith(('.png', '.svg'))}, 'Unindexed graphic')
        pages = proof(z.read('proof.pdf'), index, grid, references)
    n = len(rows)
    return {'ok': True, 'rows': n, 'png': n, 'svg': n, 'pdf': n, 'pages': pages,
            'repeat_rows': n - len(first), 'side_mm': grid.side, 'pixels': grid.pixels, 'links_visited': 0}


if __name__ == '__main__':
    try:
        require(len(sys.argv) == 3, 'Usage: python -B tools/verify_press.py sample.zip original.csv')
        print(json.dumps(check(*sys.argv[1:])))
    except Exception as exc:
        message = str(exc) if isinstance(exc, Failed) else 'Cannot read or validate input'
        print(json.dumps({'ok': False, 'error': message}))
        sys.exit(1)
