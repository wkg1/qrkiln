import {build} from 'esbuild'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {deflateSync} from 'node:zlib'
import assert from 'node:assert/strict'

const read=file=>readFileSync(file)
const text=file=>read(file).toString('utf8').replaceAll('\r\n','\n')
const base64=buf=>buf.toString('base64')
const zip=buf=>base64(deflateSync(buf,{level:9}))
const pdf='node_modules/pdfjs-dist/'
const rules={bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',minify:true,
  legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'},metafile:true}
const file=path=>join(pdf,path)
const versions=JSON.parse(text('package-lock.json')).packages
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pkg=JSON.parse(text('package.json'))

// Interleave small blocks before zlib so that identical fonts in successive
// PDFs stay inside the DEFLATE history window. Store lengths to undo the layout.
function samplePack(dir,names){
  const block=4096
  const items=names.map(stem=>{
    const name=stem+'.pdf'
    return {name,data:read('examples/'+dir+'/'+name)}
  })
  const chunks=[]
  for(let i=0;i<Math.max(...items.map(f=>f.data.length));i+=block){
    for(const {data} of items)chunks.push(data.subarray(i,i+block))
  }
  return {block,files:items.map(f=>[f.name,f.data.length]),zlib:zip(Buffer.concat(chunks))}
}

export async function buildProof({version=pkg.version,exampleDir='examples/proof',entry='src/proofApp.tsx',output='dist/proof.html'}={}){
  const decoder=await build({...rules,entryPoints:['src/proofDecoder.ts'],loader:{'.wasm':'binary'}})
  assert.equal(decoder.outputFiles.length,1)
  const reader=decoder.outputFiles[0].text
  assert.ok(reader.length>900000&&!reader.includes('zxing_writer.wasm'))
  // Resource names are matched exactly by BinaryFiles, with no network fallback.
  const pdfSupport={}
  for(const name of readdirSync(file('cmaps')).sort().filter(n=>n.endsWith('.bcmap'))){
    pdfSupport['cMapUrl/'+name]=zip(read(file('cmaps/'+name)))
  }
  for(const name of ['openjpeg.wasm','jbig2.wasm']){
    pdfSupport['wasmUrl/'+name]=zip(read(file('wasm/'+name)))
  }
  assert.equal(Object.keys(pdfSupport).length,170)
  const embedded={
    workerPdf:zip(read(file('build/pdf.worker.min.mjs'))),
    workerReader:zip(Buffer.from(reader)),pdfSupport,releaseVersion:version,
    exampleBad:base64(read(join(exampleDir,'galley.pdf'))),
    exampleGood:base64(read(join(exampleDir,'fixed.pdf'))),
    exampleTable:text(join(exampleDir,'expected.csv')),
    revisionApproved:base64(read('examples/revision/approved.pdf')),
    revisionReprint:base64(read('examples/revision/reprint.pdf')),
    revisionCorrected:base64(read('examples/revision/corrected.pdf')),
    tallyOrder:read('examples/tally/order.csv').toString('utf8'),
    tallyPack:samplePack('tally',['sheet-a','sheet-b','sheet-c','fixed-b','fixed-c']),
    stockOrder:read('examples/stock/order.csv').toString('utf8'),
    stockPack:samplePack('stock',['sheet-a','sheet-b','fixed-b'])
  }
  const resources=Object.entries(embedded).map(([id,value])=>'export const '+id+'='+JSON.stringify(value)+';').join('\n')
  const result=await build({...rules,entryPoints:[entry,'src/proof.css'],jsx:'automatic',jsxImportSource:'preact',
    loader:{'.woff2':'dataurl'},outdir:'dist/proof-assets',plugins:[
      {name:'offline-pdf',setup(build){
        build.onResolve({filter:/^proof:assets$/},()=>({path:'assets',namespace:'embedded'}))
        build.onLoad({filter:/.*/,namespace:'embedded'},()=>({contents:resources,loader:'js'}))
      }}
    ]})
  assert.equal(result.outputFiles.length,2)
  // The printable report is a separate document encoded as JS strings. Keep
  // those delimiters invisible to static hosts which add HTML to the wrapper.
  const script=result.outputFiles.find(f=>f.path.endsWith('.js')).text
    .replace(/<(?=\/?(?:!doctype|head|body|html|title|script|meta|style)\b)/gi,()=>String.raw`\x3c`)
    .replaceAll('\r\n','\n')
  const css=result.outputFiles.find(f=>f.path.endsWith('.css')).text
  for(const meta of Object.values(result.metafile.outputs)){
    assert.ok(meta.imports.every(i=>!i.external||i.kind==='dynamic-import'&&i.path.startsWith('node:')))
  }
  const notices=['QRKiln Proof '+version,text('LICENSE')]
  const vendors=['preact','lucide-preact','fflate','@fontsource-variable/manrope','@fontsource/ibm-plex-mono','pdfjs-dist','zxing-wasm']
  for(const name of vendors){
    const path='node_modules/'+name
    notices.push(name+' '+versions[path].version,text(path+'/LICENSE'))
  }
  notices.push('The bundled PDF.js web renderer and its worker are from Mozilla. The reader uses ZXing-C++ (16f1d281f280700abb73ea14b16f6af197a98a09) and ZXingWasm.cpp under the Apache License, Version 2.0, reproduced above. The JS distribution is bundled and minified. Only the reader build of ZXing-WASM is included.',
    'https://github.com/zxing-cpp/zxing-cpp','https://github.com/Sec-ant/zxing-wasm','https://github.com/mozilla/pdf.js')
  for(const name of ['cmaps/LICENSE','wasm/LICENSE_JBIG2','wasm/LICENSE_OPENJPEG','wasm/LICENSE_PDFJS_JBIG2','wasm/LICENSE_PDFJS_OPENJPEG']){
    notices.push('pdfjs-dist/'+name,text(file(name)))
  }
  const digest=createHash('sha256').update(script).digest('base64')
  const csp="default-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; script-src 'sha256-"+digest+"' 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:"
  const icon='data:image/svg+xml;base64,'+base64(read('public/icon.svg'))
  const html=text('proof.html')
    .replace('<meta charset="utf-8">',v=>v+'\n  <meta http-equiv="Content-Security-Policy" content="'+csp+'">')
    .replace('href="./icon.svg"',()=>'href="'+icon+'"')
    .replace('</head>',()=>'<style>'+css+'</style>\n</head>')
    .replace('</body>',()=>'<pre hidden id="proof-licenses">'+escape(notices.join('\n\n'))+'</pre>\n<script type="module">'+script+'</script>\n</body>')
  assert.equal((html.match(/<\/script>/ig)||[]).length,1)
  assert.ok(!/<script[^>]+src=/i.test(html)&&!html.includes('file:///')&&!html.includes(process.cwd()))
  mkdirSync(resolve(output,'..'),{recursive:true})
  writeFileSync(output,html)
  console.log(output,Buffer.byteLength(html),'bytes')
  return html
}
