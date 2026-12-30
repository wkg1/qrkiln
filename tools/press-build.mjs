import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'

const text=path=>readFileSync(path,'utf8')

/** Compile the separate HTML file without changing the 3D studio's dependency graph. */
export async function buildPress(version,notices) {
  const compiled=await build({
    entryPoints:['src/press.tsx','src/press.css'],
    bundle:true,format:'esm',target:'es2022',platform:'browser',jsx:'automatic',jsxImportSource:'preact',
    loader:{'.woff2':'dataurl'},outdir:'dist/press-assets',write:false,
    define:{'process.env.NODE_ENV':'"production"'},minify:true,legalComments:'inline',metafile:true
  })
  assert.equal(compiled.outputFiles.length,2)
  for(const meta of Object.values(compiled.metafile.outputs)){
    assert.ok(meta.imports.every(i=>!i.external&&i.kind==='url-token'&&i.path.startsWith('data:font/woff2;base64,')))
  }
  const js=compiled.outputFiles.find(f=>f.path.endsWith('press.js')).text
  const css=compiled.outputFiles.find(f=>f.path.endsWith('press.css')).text
  assert.equal((css.match(/data:font\/woff2;base64,/g)||[]).length,3)
  assert.ok(js.includes('QRKiln')&&js.includes(version)&&!js.includes('node:fs'))
  const secure='<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; object-src \'none\'; base-uri \'none\'; frame-src \'none\'; form-action \'none\'; img-src \'self\' data: blob:; font-src data:">'
  const icon='data:image/svg+xml;base64,'+readFileSync('public/icon.svg').toString('base64')
  const credits='<pre hidden id="press-license">'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</pre>'
  const html=text('press.html')
    .replace('<head>',()=>'<head>\n  '+secure)
    .replace('href="./icon.svg"',()=>'href="'+icon+'"')
    .replace('<link rel="stylesheet" href="./src/press.css">',()=>'<style>'+css+'</style>')
    .replace('<script type="module" src="./src/press.tsx"></script>',()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
    .replace('</body>',()=>credits+'\n</body>')
  assert.ok(html.includes(secure)&&html.includes('SIL OPEN FONT LICENSE')&&html.includes('@fontsource-variable/newsreader'))
  assert.ok(!html.includes('./src/press')&&!/<script[^>]+src=/i.test(html))
  assert.equal((html.match(/<\/script>/ig)||[]).length,1)
  const name='QRKiln-'+version+'-press.html'
  writeFileSync('dist/press.html',html)
  writeFileSync('release/'+name,html)
  return name
}
