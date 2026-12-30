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
  for(const name of [zipName,htmlName]){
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
