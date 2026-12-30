"""Independent verification for the QRKiln fixed-slot fixture examples.
Pass either a jig example directory or a genuine fixture ZIP. The --repeat
flag checks the smaller three-tag confirmation sample used during QA.
"""
import argparse
import csv
import io
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import numpy as np
import pymupdf as fitz
from PIL import Image
import zxingcpp


def check(path: Path, repeat=False):
    source = path
    size = 3 if repeat else 20
    data = {}
    if path.is_dir():
        data = {p.name:p.read_bytes() for p in path.iterdir() if p.is_file()}
    else:
        with ZipFile(path) as archive:
            names = archive.namelist()
            assert len(names) == len(set(names)) and not archive.testzip()
            assert all(not n.startswith('/') and '\\' not in n and '..' not in n for n in names)
            assert sum(f.file_size for f in archive.infolist()) < 40_000_000
            prefix = 'workshop/jig/' if 'workshop/jig/jig.json' in names else ''
            data = {n[len(prefix):]:archive.read(n) for n in names if n.startswith(prefix)}
    def table(name):
        return list(csv.DictReader(io.StringIO(data[name].decode('utf-8-sig'))))

    jobs = ([b'https://example.com/1',b'https://example.com/2',b'https://example.com/1'] if repeat else
            [f'BIN-{i:03d}'.encode() for i in range(1, size + 1)])
    if 'items.csv' in data:
        assert [r['payload'].encode() for r in table('items.csv')] == jobs
        assert [r['label'] for r in table('items.csv')] == [f'BIN {i:03d}' for i in range(1,21)]
    if repeat:
        assert '1, 3' in data['READ-ME.txt'].decode()
    slots, loads = table('slots.csv'),table('loads.csv')
    assert len(slots) == size
    assert [int(r['verified']) for r in loads] == ([3] if repeat else [9,9,2])
    fixture = json.loads(data['jig.json'])
    assert fixture == dict(width=180,height=180,columns=3,rows=3,firstX=30,firstY=30,pitchX=60,pitchY=60,skip=0)

    def capture(pixels, number, border=0):
        height,width = pixels.shape
        assert height == width
        hits = zxingcpp.read_barcodes(pixels,formats=zxingcpp.BarcodeFormat.QRCode,try_invert=False)
        actual = {}
        for hit in hits:
            assert hit.valid
            pts = hit.position
            x = ((pts.top_left.x + pts.bottom_right.x)/2-border)*180/(width-2*border)
            y = ((pts.top_left.y + pts.bottom_right.y)/2-border)*180/(height-2*border)
            # A captioned 40 mm tile is 48.2 mm tall. The center of its code
            # is 4.1 mm above the center of the part.
            col,row = round((x-30)/60),round((y-25.9)/60)
            assert 0 <= col < 3 and 0 <= row < 3
            assert abs(x-(30+60*col))<0.45 and abs(y-(25.9+60*row))<0.45
            slot = row*3+col
            assert slot not in actual
            actual[slot] = hit.bytes
        expected = jobs[number*9:(number+1)*9]
        assert actual == dict(enumerate(expected)), (source.name,number,len(actual))
        return len(expected)

    for i,slot in enumerate(slots):
        page,index = divmod(i,9)
        row,col = divmod(index,3)
        expect = [page+1,row+1,col+1,index+1,i+1,30+col*60,30+row*60,10+col*60,5.9+row*60,40,48.2]
        assert np.allclose([float(v) for v in slot.values()],expect,atol=.00001)

    result = dict(svg_reads=0,diagram_reads=0,blank_positions=0,pdf_pages=0)
    ns = '{http://www.w3.org/2000/svg}'
    for i,load in enumerate(loads):
        name = f'load-{i+1:03d}.svg'
        assert load['file'] == name
        assert int(load['first_item']) == i*9+1 and int(load['last_item']) == min(size,i*9+9)
        art = data[name]
        root = ET.fromstring(art)
        assert root.tag==ns+'svg' and root.attrib == {'viewBox':'0 0 180 180','fill-rule':'evenodd','width':'180mm','height':'180mm'}
        assert len(root) == int(load['verified'])
        points = []
        for index,group in enumerate(root):
            assert group.tag == ns+'g' and len(group)==1 and set(group.attrib)=={'transform'}
            transform = re.fullmatch(r'translate\(([\d.]+) ([\d.]+)\)',group.attrib['transform'])
            assert transform
            x,y = map(float,transform.groups())
            assert abs(x-(10+60*(index%3)))<.00001 and abs(y-(5.9+60*(index//3)))<.00001
            mark = group[0]
            assert mark.tag == ns+'path' and not len(mark) and mark.attrib['fill']=='#000000'
            assert set(mark.attrib)=={'fill','d'} and re.fullmatch(r'[MLZ0-9. ]+',mark.attrib['d'])
            xy = np.array(re.findall(r'[ML]([0-9.]+) ([0-9.]+)',mark.attrib['d']),dtype=float)
            points.append(xy + [x,y])
        pts = np.concatenate(points)
        bounds = np.r_[pts.min(0),np.ptp(pts,axis=0)]
        assert np.allclose(bounds,[float(load[k]) for k in ['ink_left_mm','ink_top_mm','ink_width_mm','ink_height_mm']],rtol=0,atol=.00001)
        result['blank_positions'] += 9-len(root)
        with fitz.open(stream=art,filetype='svg') as doc:
            assert np.allclose([doc[0].rect.width,doc[0].rect.height],[180*72/25.4]*2,atol=.02)
            for dpi in (120,240,360):
                pic = doc[0].get_pixmap(dpi=dpi,colorspace=fitz.csGRAY)
                pixels = np.frombuffer(pic.samples,dtype=np.uint8).reshape(pic.height,pic.width)
                for pos in range(len(root),9):
                    row,col = divmod(pos,3)
                    assert pixels[int(row*pic.height/3):int((row+1)*pic.height/3),int(col*pic.width/3):int((col+1)*pic.width/3)].min()==255
                result['svg_reads'] += capture(pixels,i)
        diagram = name.replace('.svg','.png')
        if diagram in data:
            with Image.open(io.BytesIO(data[diagram])) as img:
                assert img.size == (1176,1176)
                result['diagram_reads'] += capture(np.array(img.convert('L')),i,48)
    for name,body in data.items():
        if re.fullmatch(r'checklist(?:-en|-zh)?\.pdf',name):
            with fitz.open(stream=body,filetype='pdf') as doc:
                assert len(doc)==len(loads) and not doc.is_repaired and not doc.embfile_count()
                for index,page in enumerate(doc):
                    assert not page.get_links() and not page.first_annot
                    lines=page.get_text().splitlines()
                    assert loads[index]['file'] in lines
                    assert [v for v in lines if re.fullmatch(r'#\d+',v)] == ['#'+str(k+1) for k in range(index*9,min(size,index*9+9))]
                result['pdf_pages'] += len(doc)
        if name.endswith(('.svg','.pdf','.json')) or name in ['loads.csv','slots.csv']:
            assert all(plain not in body for plain in jobs)
    assert result['pdf_pages'] and result['svg_reads']==size*3
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('--repeat',action='store_true')
    args=parser.parse_args()
    if not __debug__:
        parser.error('Run without Python optimization to preserve assertions.')
    print(json.dumps(check(args.source,args.repeat),indent=2))
