"""Reconstruct the two public Soundings examples with a second PDF renderer.
Run after packaging with the dependencies listed in tools/requirements-qa.txt.
Only the shipped examples are opened, and no URLs are requested.
"""
import csv
import hashlib
import io
import json
import sys
from pathlib import Path
from zipfile import ZipFile
import fitz
import numpy as np
import zxingcpp

def verify(folder):
    f=lambda name:(folder/name).read_bytes()
    expected=list(csv.DictReader(io.StringIO(f('expected.csv').decode('utf-8-sig'))))
    assert len(expected)==8
    for i,row in enumerate(expected,1):
        assert int(row['page'])==i and row['url']==f'https://example.org/audio/{i:03d}'
    truth={'galley':[1,3,2,4,0,6,6,8],'fixed':list(range(1,9))}
    changed={2,3,5,7}
    masks={}
    reads=0
    for edition,ids in truth.items():
        with fitz.open(stream=f(edition+'.pdf'),filetype='pdf') as doc:
            assert len(doc)==8 and not doc.is_repaired
            assert not doc.needs_pass and not doc.embfile_count()
            assert doc.get_toc()==[] and not doc.is_form_pdf
            for i,page in enumerate(doc):
                assert not page.get_links() and not list(page.annots() or [])
                assert abs(page.rect.width*25.4/72-148)<0.1 and abs(page.rect.height*25.4/72-210)<0.1
                for dpi in (144,216,300):
                    pic=page.get_pixmap(dpi=dpi,colorspace=fitz.csGRAY,alpha=False)
                    arr=np.frombuffer(pic.samples,dtype=np.uint8).reshape(pic.height,pic.width)
                    decoded=zxingcpp.read_barcodes(arr,formats=zxingcpp.BarcodeFormat.QRCode)
                    assert len(decoded)==(1 if ids[i] else 0),(edition,i+1,dpi)
                    if ids[i]:
                        assert decoded[0].bytes==expected[ids[i]-1]['url'].encode()
                        reads+=1
                    if dpi==144:
                        if edition=='galley':
                            masks[i]=arr.copy()
                        else:
                            y,x=np.where(arr!=masks.pop(i))
                            if i+1 not in changed:
                                assert not len(x)
                            else:
                                assert len(x)>0 and x.min()>pic.width*.68 and y.min()>pic.height*.70
                                assert np.ptp(x)<=150 and np.ptp(y)<=150
    entries=list(csv.DictReader(io.StringIO(f('review.csv').decode('utf-8-sig'))))
    assert len(entries)==9
    found=[(i+1,n) for i,n in enumerate(truth['galley']) if n]
    claims=[]
    for result in entries:
        assert result['scope']=='URL_PAGE_COUNT' and result['link_check']=='NOT_VISITED'
        scan=int(result['scan']) if result['scan'] else None
        if scan:
            pp,n=found[scan-1]
            claims.append(scan)
            assert pp==int(result['actual_page'])
        if result['source_row']:
            pos=int(result['source_row'])
            assert pos==int(result['expected_page'])
            assert result['status']==('MISSING' if not scan else 'MATCH' if pos==pp else 'WRONG_PAGE')
            if scan:
                assert n==pos
        else:
            assert result['status']=='DUPLICATE' and n==6 and pp==7
    assert sorted(claims)==list(range(1,8))
    for name in ('review-en.html','review-zh.html','review.csv'):
        doc=f(name).decode('utf-8-sig').lower()
        for item in ('https:', 'http:', 'example.org','soundings','<script','<iframe','href=', 'src='):
            assert item not in doc
        assert not any(row['label'].lower() in doc for row in expected)
    return dict(source=truth,scan_resolutions=[144,216,300],pages_rendered=48,correct_reads=reads,
                changed_pages=sorted(changed),redacted_reports=3,links_visited=0)

if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Keep assertions enabled')
    base=Path(__file__).resolve().parents[1]
    folder=base/'examples'/'proof'
    report=verify(folder)
    if len(sys.argv)>1:
        with ZipFile(sys.argv[1]) as z:
            for part in ['galley.pdf','fixed.pdf','expected.csv','pages.png','review-en.html','review-zh.html','review.csv']:
                assert z.read('workshop/proof-'+part)==(folder/part).read_bytes()
            checker=z.read('proof.html')
            assert checker==(base/'dist'/'proof.html').read_bytes()
            report.update(archive=True,checker_sha256=hashlib.sha256(checker).hexdigest())
    print(json.dumps(report,indent=2))
