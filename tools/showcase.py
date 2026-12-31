"""Build the read-only public workshop from a verified offline ZIP.
This creates a local tar.gz and manifest only. It never reads credentials or deploys a site.
"""
import argparse
import gzip
import hashlib
import io
import json
import re
import tarfile
from html import unescape
from pathlib import Path
from urllib.parse import urljoin,urlparse
from zipfile import ZipFile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('hostname',help='the HTTPS hostname used for canonical URLs')
args=parser.parse_args()
if not re.fullmatch(r'[a-z0-9-]+(?:\.[a-z0-9-]+)+',args.hostname) or not __debug__:
    parser.error('Supply a hostname and keep Python assertions on.')
public='https://'+args.hostname+'/'
version=json.loads(Path('package.json').read_text(encoding='utf-8'))['version']
out=Path('release')
repo='https://github.com/wkg1/qrkiln'
bundle=out/('QRKiln-'+version+'-workshop.zip')
digests=dict(line.split('  ')[::-1] for line in (out/'SHA256SUMS.txt').read_text().splitlines())
assert hashlib.sha256(bundle.read_bytes()).hexdigest()==digests[bundle.name]
external=['12-tables-prusa.3mf','12-tables-standard.3mf','table-01.stl','jig/tray/tray.stl','jig/tray/tray.scad']
documents=['index.html','zh.html','jig.html','jig-zh.html','compare.html','compare-zh.html','tally.html','tally-zh.html']
assets={}
allowed={'html','png','jpg','css','woff2','csv','svg','pdf','json','txt','stl'}
csp='<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; base-uri \'none\'; form-action \'none\'; object-src \'none\'; frame-src \'none\'">'
with ZipFile(bundle) as zipdata:
    for item in sorted(zipdata.namelist()):
        if not item.startswith('workshop/'):
            continue
        name=item.removeprefix('workshop/')
        if name in external:
            # Large downloads live with their original GitHub sources.
            assert zipdata.read(item)==(Path('examples')/name).read_bytes()
            continue
        if name.endswith('.md'):
            continue
        assert re.fullmatch(r'(?:jig/(?:tray/)?)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*',name)
        assert name.rsplit('.',1)[-1] in allowed
        content=zipdata.read(item)
        if name in documents:
            html=content.decode()
            html=html.replace('https://wkg1.github.io/qrkiln/workshop/',public)
            html=html.replace('../studio.html','studio.html').replace('../press.html','press.html')
            html=html.replace('../proof.html','proof.html')
            html=html.replace('<head>','<head>\n  '+csp)
            for remote in external:
                url='https://raw.githubusercontent.com/wkg1/qrkiln/v'+version+'/examples/'+remote
                html=html.replace('href="'+remote+'"','href="'+url+'"')
            if name.endswith('zh.html'):
                note='在线版仅供体验，请使用示例数据。正式订单请下载离线版。'
                privacy='托管与流量统计'
            else:
                note='Sample data only in the online studio. Download the offline version for private orders.'
                privacy='Hosting and traffic data'
            html=html.replace('<div class="wrap fine">','<p class="wrap hosted">'+note+' <a href="https://deed.page/privacy">'+privacy+' ↗</a></p><div class="wrap fine">')
            content=html.encode()
        assets[name]=content

studio=Path('dist/demo.html').read_text(encoding='utf-8')
code=r'<script type="module">([\s\S]*?)</script>'
assert re.search(code,studio)[1]==re.search(code,Path('dist/studio.html').read_text(encoding='utf-8'))[1]
studio=studio.replace('<head>','<head>\n  '+csp)
studio=studio.replace('https://wkg1.github.io/qrkiln/share.png',public+'table-01.jpg')
studio=studio.replace('https://wkg1.github.io/qrkiln/',public+'studio.html')
studio=studio.replace('</style>','\n@media(min-width:921px){.work{height:calc(100dvh - var(--header) - 84px)}}body{padding-bottom:48px}\n</style>',1)
assert 'noindex' in studio and 'Third-party preview' in studio and 'SIL OPEN FONT LICENSE' in studio
assets['studio.html']=studio.encode()
pressfile=out/('QRKiln-'+version+'-press.html')
press=pressfile.read_bytes()
assert hashlib.sha256(press).hexdigest()==digests[pressfile.name]
assert press==Path('dist/press.html').read_bytes()
preview=press.decode()
assert "connect-src 'none'" in preview and 'SIL OPEN FONT LICENSE' in preview
pressmeta=[
    '<link rel="canonical" href="'+public+'press.html">',
    '<meta property="og:title" content="QRKiln Press · Batch QR artwork for books">',
    '<meta property="og:image" content="'+public+'press-book.jpg">',
    '<meta property="og:description" content="A 60-chapter book. Every SVG and PNG checked against its URL. Get a print proof and a file index.">',
    '<style>footer{padding-bottom:54px}</style>'
]
preview=preview.replace('</head>','\n'.join(pressmeta)+'\n</head>')
assert re.search(code,preview)[1]==re.search(code,press.decode())[1]
assets['press.html']=preview.encode()

# Preserve the portable checker's inline script digest. Only add metadata and room for the host footer.
checker_name='QRKiln-'+version+'-proof.html'
checker=(out/checker_name).read_bytes()
assert checker==Path('dist/proof.html').read_bytes()
assert hashlib.sha256(checker).hexdigest()==digests[checker_name]
checker=checker.decode()
assert "connect-src 'none'" in checker and "worker-src blob:" in checker and 'QRKiln Proof' in checker
meta=[
   '<link rel="canonical" href="'+public+'proof.html">',
   '<meta property="og:title" content="QRKiln Proof · Compare QR codes in two PDFs or check a CSV">',
   '<meta property="og:image" content="'+public+'proof-pages.png">',
   '<meta property="og:description" content="Check barcode quantities across PDFs, compare two label sheets or verify QR codes by book page.">',
   '<style>footer{padding-bottom:54px}</style>'
]
online_checker=checker.replace('</head>','\n'.join(meta)+'\n</head>',1)
assert re.search(code,online_checker)[1]==re.search(code,checker)[1]
assets['proof.html']=online_checker.encode()
# The unchanged offline module links from Help to ./workshop/{index,zh}.html.
# Keep those routes usable on a host serving the guides at the site root.
aliases=[]
for page in ('index.html','zh.html'):
    assert './workshop/'+page in studio
    alias='workshop/'+page
    html=assets[page].decode()
    html=re.sub(r'\b(src|href)="(?!https:|#)([^"]+)"',r'\1="../\2"',html)
    html=html.replace('<head>','<head>\n  <meta name="robots" content="noindex">')
    assets[alias]=html.encode()
    aliases.append(alias)
assets['workshop.css']+=b'\nfooter .hosted{margin-top:2.5rem;font:500 .86rem/1.6 var(--mono)}footer .hosted a{text-decoration:underline}footer{padding-bottom:4.4rem}\n'
assets['robots.txt']=('User-agent: *\nAllow: /\nSitemap: '+public+'sitemap.xml\n').encode()
sitemap=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
sitemap.extend('  <url><loc>'+public+('' if name=='index.html' else name)+'</loc></url>' for name in documents+['press.html','proof.html'])
assets['sitemap.xml']=('\n'.join(sitemap)+'\n</urlset>\n').encode()
assets['llms.txt']=('\n'.join([
   '# QRKiln',
   '',
   '> Free offline barcode counts, book and label PDF proofing and a QR tag studio. Use public examples online and the offline release for real orders.',
   '',
   '## Examples',
   '- [12 table tags on one plate]('+public+'): 3MF, STL, customer proof and a PrusaSlicer comparison.',
   '- [Nine-slot laser jig]('+public+'jig.html): CSV pairs, black engraving SVGs and loading checklist.',
   '- [Bulk QR graphics for books]('+public+'press.html): 60 example chapters with a PNG, SVG, URL index and printed proof.',
   '- [Check a final PDF]('+public+'proof.html): Compare QR codes against a page list and export a redacted review.',
   '- [Count barcodes across PDFs]('+public+'tally.html) with a CSV order. Try 12 tickets or 100 warehouse labels.',
   '- [中文批量条码对账]('+public+'tally-zh.html)',
   '- [Compare QR codes in two PDFs]('+public+'compare.html): Six tea labels, two changed QR messages and a 6 mm shift. Check a corrected reprint.',
   '- [中文包装再版对码]('+public+'compare-zh.html)',
   '- [中文印前对码]('+public+'proof.html?lang=zh)',
   '- [中文图书二维码]('+public+'press.html?lang=zh)',
   '- [中文桌牌教程]('+public+'zh.html)',
   '- [中文激光夹具教程]('+public+'jig-zh.html)',
   '',
   '## Software',
   '- [MIT source]('+repo+')',
   '- [Downloadable releases]('+repo+'/releases/latest)',
   '- [Barcode quantity CLI]('+repo+'/blob/main/docs/tally-cli.md)',
   '- [Offline CLI]('+repo+'/blob/main/docs/cli.md)',
   ''
])).encode()
for name in documents+aliases:
    html=assets[name].decode()
    assert 'wkg1.github.io' not in html and ('noindex' in html)==(name in aliases)
    for raw in re.findall(r'\b(?:src|href)="([^"]+)"',html):
        url=urlparse(urljoin(public+name,unescape(raw)))
        assert url.scheme=='https'
        if url.hostname==args.hostname:
            assert url.path=='/' or url.path[1:] in assets,(name,raw)
        else:
            assert url.hostname in ['github.com','raw.githubusercontent.com','forum.lightburnsoftware.com','deed.page','app.royalty.dev']
    assert 'https://app.royalty.dev/wkg1/qrkiln' in html
    assert csp in html
with (out/'showcase.tar.gz').open('wb') as target:
    with gzip.GzipFile(fileobj=target,mode='wb',filename='',mtime=0,compresslevel=8) as gz:
        with tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as tar:
            for name,content in sorted(assets.items()):
                info=tarfile.TarInfo(name)
                info.size=len(content)
                info.mode=0o644
                tar.addfile(info,io.BytesIO(content))
compressed=(out/'showcase.tar.gz').stat().st_size
print(len(assets),'published files',sum(map(len,assets.values())),'bytes unpacked,',compressed,'compressed')
# A larger site uses the host's manifest upload. Keep every individual asset below the body cap.
assert max(map(len,assets.values())) < 3_950_000 and sum(map(len,assets.values())) < 25_000_000
files=[dict(path=p,size=len(b),sha256=hashlib.sha256(b).hexdigest()) for p,b in sorted(assets.items())]
(out/'showcase-files.json').write_text(json.dumps(files,indent=2)+'\n',encoding='utf-8')
