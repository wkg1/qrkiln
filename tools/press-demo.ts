import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
import {PRESS_DEFAULTS,pressItems} from '../src/pressInput'
import {bookCsv} from '../src/pressExamples'
import {pressBundle} from '../src/pressBundle'
import {planPress} from '../src/pressArt'
import {readPrintFile} from './press-reader'

const csv=bookCsv('en')
const plan=planPress(pressItems(csv,PRESS_DEFAULTS),PRESS_DEFAULTS)
assert.equal(plan.codes.length,60)
let checked=0
const bytes=await pressBundle(plan,'a4','en',readPrintFile,n=>{checked=n})
const files=unzipSync(bytes)
assert.equal(checked,120)
assert.equal(Object.keys(files).length,125)
const output='examples/press/'
mkdirSync(output,{recursive:true})
writeFileSync(output+'chapters.csv',csv)
writeFileSync(output+'chapters-zh.csv',bookCsv('zh'))
for(const name of ['proof.pdf','report.csv','index.csv','PNG/chapter-001.png','SVG/chapter-001.svg']){
  writeFileSync(output+name.split('/').at(-1),files[name]!)
}
writeFileSync(output+'press-60.zip',bytes)
console.log('Press',JSON.stringify({codes:plan.codes.length,...plan.grid,checked,files:Object.keys(files).length,bytes:bytes.length}))
