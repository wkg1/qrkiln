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
  for(const name of [zipName,htmlName,`release/qrkiln-cli-${version}.tgz`]){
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
  assert.equal(Object.keys(files).length,31)
  for(const name of Object.keys(files)){
    assert.match(name,/^(?:workshop\/)?[a-zA-Z0-9_.-]+$/)
    assert.doesNotMatch(name,/\.(?:g|gcode|bgcode|gco|exe|bat|cmd)$/i)
    if(name!=='START.txt')assert.equal(Buffer.compare(files[name],readFileSync('dist/'+name)),0)
  }
  assert.equal(text('studio.html'),readFileSync(htmlName,'utf8'))
  for(const name of ['workshop/index.html','workshop/zh.html']){
    const html=text(name)
    assert.doesNotMatch(html,/<(?:script|iframe|object)\b|(?:src|action)="https?:/i)
    for(const item of html.matchAll(/\b(?:src|href)="([^"]+)"/g)){
      const url=new URL(item[1].replaceAll('&amp;','&'),'https://example.org/'+name)
      if(url.origin==='https://example.org') assert.ok(files[url.pathname.slice(1)],item[1])
      else assert.ok(['https://wkg1.github.io','https://github.com','https://app.royalty.dev'].includes(url.origin))
    }
    assert.ok(html.includes(name.endsWith('zh.html')?'CNY 84.80':'USD 41.76'))
    for(const preset of ['tables','guest','inventory','estimate']) assert.ok(html.includes('template='+preset))
    assert.ok(html.includes('id="w48"')&&html.includes('id="w47" checked'))
  }
  const cut=text('workshop/inventory-cut.svg')
  assert.equal(cut.match(/stroke="#ff0000"/g)?.length,20)
  assert.equal(cut.match(/fill="#000000"/g)?.length,20)
  assert.doesNotMatch(cut,/<(?:text|script|image)\b/i)
  const sums=readFileSync('release/SHA256SUMS.txt','utf8').trim().split('\n')
  assert.equal(sums.length,5)
  for(const line of sums){
    const [hash,filename]=line.split('  ')
    assert.ok(filename.includes(version)&&/^[a-zA-Z0-9_.-]+$/.test(filename))
    assert.equal(createHash('sha256').update(readFileSync('release/'+filename)).digest('hex'),hash)
  }
})
