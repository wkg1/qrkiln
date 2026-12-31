import {buildProof} from './build-proof.mjs'
import {spawnSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const dir='.cache/proof-lab'
await buildProof({entry:'tools/check-proof.ts',output:dir+'/checks.html'})
await buildProof({entry:'tools/check-tally.ts',output:dir+'/tally-checks.html'})
await buildProof({output:dir+'/proof.html'})
writeFileSync(dir+'/index.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>QRKiln browser checks</title><p><a href="checks.html?lang=en">Run comparison tests</a> · <a href="tally-checks.html?lang=en">Run count tests</a> · <a href="proof.html?lang=en&amp;mode=tally">Batch preview</a></p><p><a href="proof.html?lang=en&mode=compare">Preview</a></p></html>')
if(!process.argv.includes('--build-only')){
  const server=spawnSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--outDir',dir],
    {stdio:'inherit',windowsHide:true})
  process.exitCode=server.status??1
}
