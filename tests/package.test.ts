import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {unzipSync} from 'fflate'
import {createHash} from 'node:crypto'

const version=JSON.parse(readFileSync('package.json','utf8')).version
const htmlName='release/QRKiln-'+version+'-offline.html'
const zipName='release/QRKiln-'+version+'-samples.zip'
test('portable HTML has exactly the production assets, no external dependencies or parse errors',{skip:!existsSync(htmlName)},()=>{
  const html=readFileSync(htmlName,'utf8')
  const asset=(ext:string)=>readFileSync('dist/assets/'+readdirSync('dist/assets').find(n=>n.endsWith(ext))!,'utf8')
  const js=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1]
  const css=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]
  assert.ok(js&&css)
  assert.equal(js,asset('.js').replace(/<\/script/gi,'<\\/script'))
  assert.equal(css,asset('.css'))
  assert.doesNotMatch(css,/url\((?!['"]?data:)/)
  assert.doesNotMatch(html,/<(?:script|img|iframe|audio|video)\b[^>]*\ssrc=|<link[^>]+rel="(?:stylesheet|preload|modulepreload)"/i)
  assert.match(html,/SIL OPEN FONT LICENSE/i)
  assert.match(html,/Apache License/)
  const syntax=spawnSync(process.execPath,['--check','--input-type=module'],{input:js,encoding:'utf8'})
  assert.equal(syntax.status,0,syntax.stderr.slice(-400))
})
test('checksums match, and the kit includes the four source samples plus instructions',{skip:!existsSync(zipName)},()=>{
  const sums=readFileSync('release/SHA256SUMS.txt','utf8')
  for(const name of [zipName,htmlName,`release/qrkiln-cli-${version}.tgz`,`release/qrkiln-tally-${version}.tgz`,`release/QRKiln-${version}-tally.zip`]){
    const hash=createHash('sha256').update(readFileSync(name)).digest('hex')
    assert.ok(sums.includes(hash+'  '+name.replace('release/','')))
  }
  const kit=unzipSync(readFileSync(zipName))
  assert.equal(Object.keys(kit).length,23)
  for(const name of Object.keys(kit)){
    assert.match(name,/^[a-zA-Z0-9_.-]+$/)
    const path=name==='tables.csv'?'public/tables.csv':name==='README.txt'?'docs/examples.txt':'release/samples/'+name
    assert.equal(Buffer.compare(kit[name],readFileSync(path)),0)
  }
})
const guideName='release/QRKiln-'+version+'-workshop.zip'
test('the local field guide has working relative resources and no printer code or remote dependencies',
  {skip:!existsSync(guideName)},()=>{
  const files=unzipSync(readFileSync(guideName))
  const text=(name:string)=>new TextDecoder().decode(files[name])
  assert.equal(Object.keys(files).length,105)
  const kit=unzipSync(readFileSync('release/QRKiln-'+version+'-tally.zip'))
  assert.equal(Object.keys(kit).length,31)
  assert.deepEqual(kit['proof.html'],files['proof.html'])
  assert.deepEqual(kit['notices.txt'],files['workshop/notices.txt'])
  assert.deepEqual(kit['LICENSE.txt'],new Uint8Array(readFileSync('LICENSE')))
  assert.match(new TextDecoder().decode(kit['START.txt']),/proof\.html[\s\S]*stock[\s\S]*批量对账/)
  for(const part of ['order.csv','sheet-a.pdf','sheet-b.pdf','sheet-c.pdf','fixed-b.pdf','fixed-c.pdf',
    'review.csv','review-en.html','review-zh.html','matched.csv','matched-zh.html','matched-en.html',
    'ticket-02.png','ticket-07.png','ticket-11.png','tickets.png']){
    assert.equal(Buffer.compare(files['workshop/tally-'+part],readFileSync('examples/tally/'+part)),0)
    assert.deepEqual(kit['tickets/'+part],files['workshop/tally-'+part])
  }
  for(const part of ['order.csv','sheet-a.pdf','sheet-b.pdf','fixed-b.pdf','first.csv','fixed.csv',
    'first.en.html','first.zh-CN.html','fixed.en.html','fixed.zh-CN.html','stock.png']){
    const name=part==='stock.png'?'stock-labels.png':'stock-'+part
    assert.equal(Buffer.compare(files['workshop/'+name],readFileSync('examples/stock/'+part)),0)
    assert.deepEqual(kit['stock/'+part],files['workshop/'+name])
  }
  assert.equal(text('proof.html'),readFileSync('release/QRKiln-'+version+'-proof.html','utf8'))
  for(const part of ['galley.pdf','fixed.pdf','expected.csv','pages.png','review-en.html','review-zh.html','review.csv']){
    assert.equal(Buffer.compare(files['workshop/proof-'+part],readFileSync('examples/proof/'+part)),0)
  }
  for(const part of ['approved.pdf','reprint.pdf','corrected.pdf','labels.png','reprint.png','comparison.csv','comparison-en.html','comparison-zh.html']){
    assert.equal(Buffer.compare(files['workshop/revision-'+part],readFileSync('examples/revision/'+part)),0)
  }
  assert.equal(text('press.html'),readFileSync('release/QRKiln-'+version+'-press.html','utf8'))
  for(const [target,source] of [['press-book.jpg','book.jpg'],['press-proof.pdf','proof.pdf'],['press-proof-zh.pdf','proof-zh.pdf'],['chapters.csv','chapters.csv'],['chapters-zh.csv','chapters-zh.csv']]){
    assert.equal(Buffer.compare(files['workshop/'+target],readFileSync('examples/press/'+source)),0)
  }
  for(const name of Object.keys(files)){
    assert.match(name,/^(?:workshop\/(?:jig\/(?:tray\/)?)?)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/)
    assert.doesNotMatch(name,/\.(?:g|gcode|bgcode|gco|exe|bat|cmd)$/i)
    if(name!=='START.txt')assert.equal(Buffer.compare(files[name],readFileSync('dist/'+name)),0)
  }
  assert.equal(text('studio.html'),readFileSync(htmlName,'utf8'))
  for(const name of ['workshop/index.html','workshop/zh.html','workshop/jig.html','workshop/jig-zh.html','workshop/compare.html','workshop/compare-zh.html','workshop/tally.html','workshop/tally-zh.html']){
    const html=text(name)
    assert.doesNotMatch(html,/<(?:script|iframe|object)\b|(?:src|action)="https?:/i)
    for(const item of html.matchAll(/\b(?:src|href)="([^"]+)"/g)){
      const url=new URL(item[1].replaceAll('&amp;','&'),'https://example.org/'+name)
      if(url.origin==='https://example.org') assert.ok(files[url.pathname.slice(1)],item[1])
      else assert.ok(['https://wkg1.github.io','https://github.com','https://app.royalty.dev'].includes(url.origin)||url.href==='https://forum.lightburnsoftware.com/t/justified-svg-on-lightburn/168825')
    }
    if(name.includes('/tally')){
      const lang=name.endsWith('zh.html')?'zh':'en'
      assert.ok(html.includes('../proof.html?lang='+lang+'&amp;mode=tally&amp;from=workshop'))
      assert.ok(html.includes('href="tally-review-'+lang+'.html"'))
      assert.ok(html.includes('href="stock-first.'+(lang==='zh'?'zh-CN':'en')+'.html"'))
      assert.ok(html.includes('mode=tally&amp;from=workshop&amp;sample=stock'))
      assert.ok(html.includes('href="stock-order.csv"')&&html.includes('href="tally-order.csv"'))
      assert.ok(html.includes('id="t07" checked')&&html.includes('id="t11"'))
      assert.ok(html.includes('href="https://app.royalty.dev/wkg1/qrkiln"'))
      assert.ok(html.includes('/v'+version+'/QRKiln-'+version+'-tally.zip"'))
      assert.ok(html.includes('/blob/v'+version+'/docs/tally-cli'+(lang==='zh'?'.zh-CN':'')+'.md"'))
      assert.ok(readFileSync('public/sitemap.xml','utf8').includes(name))
      continue
    }
    if(name.includes('/compare')){
      const lang=name.endsWith('zh.html')?'zh':'en'
      assert.ok(html.includes('../proof.html?lang='+lang+'&amp;mode=compare&amp;from=workshop'))
      assert.ok(html.includes('href="revision-comparison-'+lang+'.html"'))
      assert.ok(html.includes('id="reprint" checked')&&html.includes('id="spots"'))
      assert.ok(html.includes('href="revision-corrected.pdf"'))
      assert.ok(html.includes('href="https://app.royalty.dev/wkg1/qrkiln"'))
      continue
    }
    if(name.includes('/jig')){
      assert.ok(html.includes('template=jig'))
      const bounds=text('workshop/jig/loads.csv').trim().split('\n').at(-1)!.split(',').slice(4)
      assert.equal(bounds.length,4)
      for(const value of bounds)assert.ok(html.includes('<b>'+value+'</b>'))
      assert.ok(html.includes('id="p3" checked'))
      continue
    }
    assert.ok(html.includes('href="'+(name.endsWith('zh.html')?'tally-zh.html':'tally.html')+'"'))
    assert.ok(html.includes('../press.html?lang='+(name.endsWith('zh.html')?'zh':'en')+'&amp;from=workshop'))
    assert.ok(html.includes('../proof.html?lang='+(name.endsWith('zh.html')?'zh':'en')+'&amp;from=workshop'))
    assert.ok(html.includes(name.endsWith('zh.html')?'CNY 84.80':'USD 41.76'))
    for(const preset of ['tables','guest','inventory','estimate']) assert.ok(html.includes('template='+preset))
    assert.ok(html.includes('id="w48"')&&html.includes('id="w47" checked'))
  }
  const cut=text('workshop/inventory-cut.svg')
  assert.equal(cut.match(/stroke="#ff0000"/g)?.length,20)
  assert.equal(cut.match(/fill="#000000"/g)?.length,20)
  assert.doesNotMatch(cut,/<(?:text|script|image)\b/i)
  const sums=readFileSync('release/SHA256SUMS.txt','utf8').trim().split('\n')
  const expected=['offline.html','press.html','proof.html','press-60.zip','samples.zip','12-tables.zip','workshop.zip','laser-jig.zip','tally.zip']
    .map(suffix=>'QRKiln-'+version+'-'+suffix).concat('qrkiln-cli-'+version+'.tgz','qrkiln-tally-'+version+'.tgz')
  assert.deepEqual(sums.map(s=>s.split('  ')[1]).sort(),expected.sort())
  for(const line of sums){
    const [hash,filename]=line.split('  ')
    assert.ok(filename.includes(version)&&/^[a-zA-Z0-9_.-]+$/.test(filename))
    assert.equal(createHash('sha256').update(readFileSync('release/'+filename)).digest('hex'),hash)
  }
})
const jigKit='release/QRKiln-'+version+'-laser-jig.zip'
test('the laser kit contains a licensed offline sorting tray and black-only fixed layouts',
  {skip:!existsSync(jigKit)},()=>{
  const kit=unzipSync(readFileSync(jigKit))
  const guide=unzipSync(readFileSync(guideName))
  assert.equal(Object.keys(kit).length,18)
  for(const name of Object.keys(kit)){
    assert.match(name,/^(?:tray\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/)
    if(name==='LICENSE.txt')assert.equal(Buffer.compare(kit[name],readFileSync('LICENSE')),0)
    else{
      assert.equal(Buffer.compare(kit[name],readFileSync('examples/jig/'+name)),0)
      assert.equal(Buffer.compare(kit[name],guide['workshop/jig/'+name]),0)
    }
  }
  for(const [i,count] of [9,9,2].entries()){
    const svg=new TextDecoder().decode(kit['load-00'+(i+1)+'.svg'])
    assert.equal(svg.match(/<path fill="#000000"/g)?.length,count)
    assert.doesNotMatch(svg,/stroke|<image|<text|<script|metadat|BIN/)
  }
  for(const name of ['tray/tray.scad','tray/tray.stl','tray/tray.png','checklist-zh.pdf','checklist-en.pdf']){
    assert.ok(kit[name].byteLength>2000)
  }
})
const pressName='release/QRKiln-'+version+'-press.html'
test('Press ships a single offline HTML with fonts, license, local processing and a complete sample',{skip:!existsSync(pressName)},()=>{
  const html=readFileSync(pressName,'utf8')
  assert.equal(html,readFileSync('dist/press.html','utf8'))
  assert.match(html,/connect-src 'none'/)
  assert.doesNotMatch(html,/<(?:script|img|iframe|audio|video)\b[^>]*\ssrc=|<link[^>]+rel="(?:stylesheet|preload|modulepreload)"/i)
  const js=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1]
  const css=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]
  assert.ok(js&&css)
  assert.doesNotMatch(css,/url\((?!['"]?data:)/)
  assert.equal(css.match(/data:font\/woff2/g)?.length,3)
  assert.ok(html.includes('@fontsource-variable/newsreader')&&html.includes('SIL OPEN FONT LICENSE'))
  const syntax=spawnSync(process.execPath,['--check','--input-type=module'],{input:js,encoding:'utf8'})
  assert.equal(syntax.status,0,syntax.stderr.slice(-400))
  const example='release/QRKiln-'+version+'-press-60.zip'
  const files=unzipSync(readFileSync(example))
  assert.equal(Object.keys(files).length,125)
  assert.equal(Buffer.compare(readFileSync(example),readFileSync('examples/press/press-60.zip')),0)
  for(const name of ['index.csv','report.csv','proof.pdf']){
    assert.equal(Buffer.compare(files[name],readFileSync('examples/press/'+name)),0)
  }
  const digest=readFileSync('release/SHA256SUMS.txt','utf8')
  for(const path of [pressName,example,guideName]){
    assert.ok(digest.includes(createHash('sha256').update(readFileSync(path)).digest('hex')+'  '+path.slice('release/'.length)))
  }
})
