import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {unzipSync} from 'fflate'

const manifest=JSON.parse(readFileSync('bucket/qrkiln.json','utf8'))
const base='https://github.com/wkg1/qrkiln'
const name='QRKiln-'+manifest.version+'-workshop.zip'
const archive=process.env.QRKILN_PUBLISHED_WORKSHOP

test('Windows bucket pins a release, contains only static links and has no script or shim fields',()=>{
  assert.deepEqual(Object.keys(manifest).sort(),['description','hash','homepage','license','notes','shortcuts','url','version'])
  assert.match(manifest.version,/^\d+\.\d+\.\d+$/)
  assert.match(manifest.hash,/^[a-f0-9]{64}$/)
  assert.equal(manifest.homepage,base)
  assert.equal(manifest.license,'MIT')
  assert.equal(manifest.url,base+'/releases/download/v'+manifest.version+'/'+name)
  assert.equal(typeof manifest.description,'string')
  assert.equal(typeof manifest.notes,'string')
  assert.deepEqual(manifest.shortcuts,[
    ['proof.html','QRKiln Proof'],
    ['press.html','QRKiln Press'],
    ['studio.html','QRKiln Studio'],
    ['workshop\\index.html','QRKiln Samples'],
    ['workshop\\zh.html','QRKiln Samples - Chinese'],
  ])
})

// A developer build may differ from the published ZIP, even for the same version.
// Supply the downloaded GitHub asset for the additional byte-for-byte check.
test('Windows shortcuts open files in the workshop archive',{
  skip:!archive&&!existsSync('release/'+name),
},()=>{
  const bytes=readFileSync(archive??('release/'+name))
  if(archive)assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.hash)
  const zip=unzipSync(bytes)
  for(const [path] of manifest.shortcuts){
    const target=path.replaceAll('\\','/')
    assert.ok(zip[target]?.length>0,target)
    assert.match(new TextDecoder().decode(zip[target]).trimStart(),/^<!doctype html>/i)
  }
  for(const file of Object.keys(zip)){
    assert.doesNotMatch(file,/^\/|\\|\.\.\/|:|\.(?:com|exe|bat|cmd|vbs|lnk|ps1|msi|scr|hta)$/i)
  }
})
