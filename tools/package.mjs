import {readFileSync,writeFileSync,existsSync,mkdirSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {strToU8,zipSync} from 'fflate'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {buildPress} from './press-build.mjs'
import {buildProof} from './build-proof.mjs'

const text=path=>readFileSync(path,'utf8')
const pack=JSON.parse(text('package.json'))
const lock=JSON.parse(text('package-lock.json'))
const version=pack.version
mkdirSync('release',{recursive:true})
const licenseLines=['QRKiln '+version,'',text('LICENSE'),'Third-party notices','']
for(const [root,meta] of Object.entries(lock.packages)){
  if(!root||meta.dev)continue
  const notices=readdirSync(root).filter(f=>/^(licen[sc]e|notice)([.-]|$)/i.test(f))
  if(!notices.length)throw Error('Missing license for '+root)
  licenseLines.push('-'.repeat(60),root.replace(/^node_modules\//,'')+' '+meta.version+' ('+meta.license+')','')
  for(const n of notices)licenseLines.push(text(join(root,n)).trim(),'')
}
const licenses=licenseLines.join('\n')
writeFileSync('dist/notices.txt',licenses)
const index=text('dist/index.html')
// The offline file may be saved alone in any directory. Only the
// separate field guide package includes neighboring HTML pages.
let html=index.replace(/ +<p><a href="\.\/workshop\/".*<\/p>\r?\n/,'').replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+)"><\/script>/g,(_,file)=>{
  const script=text('dist/'+file)
  return '<script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script>'
}).replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+)">/g,(_,file)=>'<style>'+text('dist/'+file)+'</style>')
.replace('href="./icon.svg"','href="data:image/svg+xml;base64,'+readFileSync('dist/icon.svg').toString('base64')+'"')
.replace('</body>',()=>'<script type="text/plain" id="license-notices">'+licenses.replace(/<\/script/gi,'<\\/script')+'</script>\n</body>')
if(/(?:src|href)="\.\/assets|url\(\.?\/?assets/i.test(html)||!html.includes('<script type="module">')||!html.includes('<style>'))throw Error('The output contains an unbundled asset')
const name='QRKiln-'+version+'-offline.html'
writeFileSync('release/'+name,html)
writeFileSync('dist/.nojekyll','')
const press=await buildPress(version,licenses)
const pressExample='QRKiln-'+version+'-press-60.zip'
writeFileSync('release/'+pressExample,readFileSync('examples/press/press-60.zip'))
const proof='QRKiln-'+version+'-proof.html'
writeFileSync('release/'+proof,await buildProof({version}))
const names=[name,press,pressExample,proof,`qrkiln-cli-${version}.tgz`,`qrkiln-tally-${version}.tgz`]
if(existsSync('release/samples/proof.pdf')){
  const kit={}
  for(const part of ['keytag','arch','disc','tile']){
    for(const ext of ['-view.png','.png','.svg','.stl','.3mf']){
      const file=part+ext
      kit[file]=readFileSync('release/samples/'+file)
    }
  }
  kit['proof.pdf']=readFileSync('release/samples/proof.pdf')
  kit['README.txt']=strToU8(text('docs/examples.txt'))
  kit['tables.csv']=readFileSync('public/tables.csv')
  const zipped='QRKiln-'+version+'-samples.zip'
  writeFileSync('release/'+zipped,zipSync(kit,{level:6,mtime:new Date(2026,0,1)}))
  names.push(zipped)
}
if(existsSync('examples/12-tables-prusa.3mf')){
  const contents={'tables.csv':readFileSync('public/tables.csv')}
  for(const file of ['README.md','table-01.stl','table-01.jpg','plate.png','placement.csv','actual-size.pdf',
    '12-tables-standard.3mf','12-tables-prusa.3mf','12-tables-cut.svg','sample-proof-en.pdf','sample-proof-zh.pdf']){
    const bytes=readFileSync('examples/'+file)
    contents[file]=file==='README.md'?strToU8(bytes.toString().replace('../public/tables.csv','tables.csv').replace('../docs/cli.md','https://github.com/wkg1/qrkiln/blob/main/docs/cli.md')):bytes
  }
  const order='QRKiln-'+version+'-12-tables.zip'
  writeFileSync('release/'+order,zipSync(contents,{level:6,mtime:new Date(2026,0,1)}))
  names.push(order)
}
execFileSync(process.execPath,['--import','tsx','tools/field-guide.ts'],{stdio:'inherit',windowsHide:true})
names.push('QRKiln-'+version+'-workshop.zip','QRKiln-'+version+'-laser-jig.zip','QRKiln-'+version+'-tally.zip')
function digest(file){
  return createHash('sha256').update(readFileSync('release/'+file)).digest('hex')+'  '+file
}
writeFileSync('release/SHA256SUMS.txt',names.map(digest).join('\n')+'\n')
console.log(names.join('\n'))
