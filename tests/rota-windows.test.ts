import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {unzipSync} from 'fflate'

const manifest=JSON.parse(readFileSync('bucket/qrkiln-rota.json','utf8'))
const filename='QRKiln-Rota-'+manifest.version+'-cafe.zip'
const published=process.env.QRKILN_PUBLISHED_ROTA
const archive=published??('release/'+filename)

test('Scoop installs Rota independently from its own release with one HTML shortcut and no scripts',()=>{
  assert.deepEqual(Object.keys(manifest).sort(),['description','hash','homepage','license','notes','shortcuts','url','version'])
  assert.match(manifest.version,/^\d+\.\d+\.\d+$/)
  assert.match(manifest.hash,/^[a-f0-9]{64}$/)
  assert.equal(manifest.homepage,'https://wkg1.github.io/qrkiln/rota.html')
  assert.equal(manifest.license,'MIT')
  assert.equal(manifest.url,'https://github.com/wkg1/qrkiln/releases/download/rota-v'+manifest.version+'/'+filename)
  assert.deepEqual(manifest.shortcuts,[['rota.html','QRKiln Rota']])
  for(const term of ['staff schedule','shift calendar','CSV to ICS'])assert.ok(manifest.description.includes(term))
  assert.match(manifest.notes,/QRKiln Rota/)
})

// A local rebuild can vary with the installed fonts. Set QRKILN_PUBLISHED_ROTA
// to the original cafe ZIP for a byte-for-byte check against the manifest.
test('Rota shortcut opens the offline app beside the English and Chinese cafe examples',{
  skip:!published&&!existsSync(archive),
},()=>{
  const bytes=readFileSync(archive)
  if(published)assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.hash)
  const files=unzipSync(bytes)
  const target=manifest.shortcuts[0][0]
  const examples=['en','zh'].flatMap(lang=>['first.csv','second.csv','cafe.json','card.png','card.ics'].map(f=>lang+'-'+f))
  assert.deepEqual(Object.keys(files).sort(),[target,'README.md','QRKiln-Rota-Weekly-EN.xlsx','QRKiln-Rota-Weekly-ZH.xlsx',...examples].sort())
  for(const entry of Object.values(files))assert.ok(entry.length>0)
  const html=new TextDecoder().decode(files[target])
  assert.match(html,/^<!doctype html>/i)
  assert.match(html,/<title>QRKiln Rota/)
  assert.match(html,/connect-src 'none'/)
  assert.doesNotMatch(html,/<script[^>]+src=/i)
})
