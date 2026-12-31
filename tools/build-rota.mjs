import {build} from 'esbuild'
import {readFileSync as read,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const text=f=>read(f,'utf8').replaceAll('\r\n','\n')
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const bundle=await build({entryPoints:['src/rota/app.tsx','src/rota/rota.css'],
  write:false,bundle:true,minify:true,format:'iife',target:'es2022',platform:'browser',
  jsx:'automatic',jsxImportSource:'preact',loader:{'.woff2':'dataurl'},outdir:'dist',
  metafile:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}})
assert.equal(bundle.outputFiles.length,2)
for(const out of Object.values(bundle.metafile.outputs)){
  assert.ok(out.imports.every(item=>item.kind==='url-token'&&item.path.startsWith('data:')))
}
const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text.replaceAll('\r\n','\n')
const css=bundle.outputFiles.find(f=>f.path.endsWith('.css')).text
const pkg=JSON.parse(text('package-lock.json')).packages
const notices=['QRKiln Rota 1.0.0',text('LICENSE')]
const vendors=new Set(Object.keys(bundle.metafile.inputs).filter(s=>s.startsWith('node_modules/')).map(s=>{
  let folder=s.slice(0,s.lastIndexOf('/'))
  while(folder&&!pkg[folder])folder=folder.slice(0,Math.max(0,folder.lastIndexOf('/')))
  assert.ok(folder,s)
  return folder
}))
for(const folder of [...vendors].sort()){
  const fs=readdirSync(folder).filter(f=>/^(licen[sc]e|notice)([.-]|$)/i.test(f))
  assert.ok(fs.length,folder)
  notices.push(folder.slice(13)+' '+pkg[folder].version,...fs.map(f=>text(folder+'/'+f)))
}
const digest=createHash('sha256').update(js).digest('base64')
const csp="default-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; script-src 'sha256-"+digest+"'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:"
const icon='data:image/svg+xml;base64,'+read('src/rota/mark.svg').toString('base64')
const html=text('rota.html')
  .replace('<meta charset="utf-8">',v=>v+'\n<meta http-equiv="Content-Security-Policy" content="'+csp+'">')
  .replace('href="./src/rota/mark.svg"',()=>'href="'+icon+'"')
  .replace('</head>',()=>'<style>'+css+'</style>\n</head>')
  .replace('</body>',()=>'<pre hidden id="licenses">'+escape(notices.join('\n\n').replace(/[ \t]+$/gm,''))+'</pre>\n<script>'+js+'</script>\n</body>')
assert.equal((html.match(/<\/script>/ig)||[]).length,1)
assert.ok(!/<script[^>]+src=/i.test(html)&&!html.includes('file:///')&&!html.includes(process.cwd()))
assert.ok(html.includes('https://app.royalty.dev/wkg1/qrkiln'))
mkdirSync('dist',{recursive:true})
mkdirSync('release',{recursive:true})
for(const file of ['dist/rota.html','release/QRKiln-Rota-1.0.0.html'])writeFileSync(file,html)
console.log('QRKiln Rota', Buffer.byteLength(html),'bytes',createHash('sha256').update(html).digest('hex'))
