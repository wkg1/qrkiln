/** Recreate public reports from the five fictional PDFs. No test-only scan data. */
import {readFileSync,writeFileSync} from 'node:fs'
import {parseTallyList,tally} from '../src/tallyCore'
import {tallyCsv,tallySheet} from '../src/tallyReport'
import {scanTallyPdf} from './tallyNode'

const root='examples/tally/'
const order=parseTallyList(readFileSync(root+'order.csv','utf8'))
for(const corrected of [false,true]){
  const main=corrected?'fixed-':'sheet-'
  const files=[]
  for(const page of ['sheet-a',main+'b',main+'c']){
    const scan=await scanTallyPdf(readFileSync(root+page+'.pdf'),'Code128','normal')
    files.push({scan})
  }
  const report=tally(files,order)
  if(!report.complete||report.reads!==12||report.ok!==corrected||
    report.missing!==(corrected?0:2)||report.excess!==(corrected?0:2))throw Error('Unexpected ticket counts')
  const name=root+(corrected?'matched':'review')
  const csv=tallyCsv(report,'Code128','normal')
  writeFileSync(name+'.csv',csv)
  for(const lang of ['en','zh'] as const){
    writeFileSync(name+'-'+lang+'.html',tallySheet(report,'Code128','normal',lang))
  }
  console.log(name,report.reads,'reads,',report.missing,'missing,',report.excess,'extra')
}
