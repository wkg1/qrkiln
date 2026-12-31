// Browser-only regression fixture. Built into .cache, never into public assets.
import '../src/proofApp'
import {exampleGood,revisionApproved,revisionCorrected,revisionReprint} from 'proof:assets'
import {bytes64} from '../src/proofScan'

const results:string[]=[]
const $=(name:string)=>document.querySelector<HTMLElement>(name)
const buttons=()=>Array.from(document.querySelectorAll('button'))
const button=(name:string)=>buttons().find(b=>b.textContent?.trim()===name)!
const click=(name:string)=>button(name).click()
function check(value:unknown,msg:string){
  if(!value)throw Error(msg)
  results.push(msg)
}
async function wait(test:()=>unknown,description:string){
  for(let i=0;i<350;i++){
    if(test())return
    await new Promise(resolve=>setTimeout(resolve,40))
  }
  throw Error('Timed out waiting for '+description)
}
function assign(index:number,bytes:BlobPart,name:string){
  const el=document.querySelectorAll<HTMLInputElement>('input[type=file]')[index]
  const dt=new DataTransfer()
  dt.items.add(new File([bytes],name,{type:'application/pdf'}))
  el.files=dt.files
  el.dispatchEvent(new Event('change',{bubbles:true}))
}
function blank(w:number,h:number,count=1){
  const ids=Array.from({length:count},(_,i)=>(i+3)+' 0 R')
  const objects=['<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count '+count+' /Kids ['+ids.join(' ')+'] >>',
    ...ids.map(()=>'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources <<>> >>')]
  let pdf='%PDF-1.4\n'
  const offsets=['0000000000 65535 f \n']
  objects.forEach((obj,i)=>{
    offsets.push(String(pdf.length).padStart(10,'0')+' 00000 n \n')
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  return pdf+'xref\n0 '+offsets.length+'\n'+offsets.join('')+'trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
}
const exists=(name:string)=>!!button(name)
const ready=()=>exists('Compare both PDFs')&&!button('Compare both PDFs').disabled
const resultsReady=()=>!!$('.revision-results')
async function run(){
  await wait(()=>exists('Compare PDFs'),'mode switch')
  click('Compare PDFs')
  await wait(()=>$('.r-source')&&document.querySelectorAll('.surface canvas').length===2,'compare demo')
  check(new URLSearchParams(location.search).get('mode')==='compare','deep link mode')
  assign(1,bytes64(revisionReprint),'B.pdf')
  await wait(()=>$('.r-source.after [title="B.pdf"]')&&exists('Clear files'),'revision user file')
  check($('.r-source.before .file-info strong')?.textContent==='Choose approved PDF'&&!ready(),'real revision removed demo A')
  assign(0,'broken','broken.pdf')
  await wait(()=>$('.r-source.before .error')?.textContent?.includes('Cannot read'),'bad A')
  assign(1,bytes64(revisionCorrected),'B2.pdf')
  await wait(()=>$('.r-source.after [title="B2.pdf"]')&&$('.leaf.after canvas'),'new B')
  check($('.r-source.before .error')&&!ready(),'A parse error still blocks after replacing B')
  assign(0,bytes64(revisionApproved),'A1.pdf')
  assign(0,bytes64(revisionReprint),'A2.pdf')
  assign(0,bytes64(revisionApproved),'A3.pdf')
  await wait(ready,'three rapid changes')
  check($('.r-source.before [title="A3.pdf"]'),'last replacement wins')
  click('Check a list')
  await wait(()=>exists('Stay here'),'confirmation')
  click('Stay here')
  await wait(()=>!$('dialog'),'stay')
  check(ready()&&$('.r-source.before [title="A3.pdf"]'),'dismissal preserved both PDFs')
  click('Compare both PDFs')
  await wait(resultsReady,'clean comparison')
  check($('#result-heading')?.classList.contains('pass')&&$('.issues')?.childElementCount===6,'six matches after replacements')
  click('Files and settings')
  await wait(ready,'back')
  assign(0,bytes64(exampleGood),'more.pdf')
  await wait(()=>ready()&&!!$('.r-source.before [title="more.pdf"]'),'larger file')
  click('Compare both PDFs')
  await wait(()=>exists('Cancel'),'abort enabled')
  check(button('Check a list').disabled&&document.querySelectorAll('input[type=file]:disabled').length===2,'busy locks files and mode')
  click('Cancel')
  await wait(()=>ready()&&$('.flag')?.textContent?.includes('Cancelled'),'cancelled')
  check(!resultsReady()&&!exists('Export review'),'no partial report on cancel')
  assign(0,blank(500,600),'a.pdf')
  assign(1,blank(500,600),'b.pdf')
  await wait(()=>ready()&&!!$('.r-source.after [title="b.pdf"]'),'two blanks')
  click('Compare both PDFs')
  await wait(resultsReady,'blanks compared')
  check($('#result-heading')?.textContent==='No codes detected'&&!$('.issues')&&!!$('.flag'),'no reads needs review')
  click('Files and settings')
  await wait(ready,'back')
  assign(1,blank(550,600,2),'2pp.pdf')
  await wait(()=>ready()&&!!$('.r-source.after [title="2pp.pdf"]'),'extra page')
  click('Compare both PDFs')
  await wait(resultsReady,'dimensions changed')
  check($('.issues')?.textContent?.includes('Resized')&&$('.issues')?.textContent?.includes('Page added'),'resize and page count findings')
  $('button[aria-label="Next item"]')!.click()
  await wait(()=>$('.leaf.before .waiting')?.textContent?.includes('Page not in this file'),'unpaired page')
  check($('.leaf.after .micro')?.textContent==='p. 2','other PDF still shows page 2')
  click('Files and settings')
  await wait(ready,'back')
  click('Check a list')
  await wait(()=>exists('Clear and switch'),'confirmation')
  click('Clear and switch')
  await wait(()=>exists('Paste list')||exists('Check all pages'),'list mode')
  check(!location.search.includes('mode=compare')&&!$('.r-source'),'mode switch clears data and address')
  click('Compare PDFs')
  await wait(()=>!!$('.r-settings select')&&exists('Check six labels')&&!button('Check six labels').disabled,'demo')
  const tolerance=$('.r-settings select') as HTMLSelectElement
  check(tolerance.value==='1','default tolerance is one mm')
  tolerance.value='5'
  tolerance.dispatchEvent(new Event('change',{bubbles:true}))
  $('.r-settings input[type=checkbox]')!.click()
  await wait(()=>($('input[type=checkbox]') as HTMLInputElement).checked,'fine scan')
  click('Check six labels')
  await wait(resultsReady,'reprint')
  check($('.issues')?.childElementCount===3&&$('.filter .micro')?.textContent?.includes('5 mm'),'two swaps and a 6 mm move at tolerance five')
  await wait(()=>document.querySelectorAll('.leaf .region').length===12,'all marks')
  check(document.querySelectorAll('.leaf .region.selected').length===2,'one active pair')
  $('.leaf.before .region.good')!.click()
  await wait(()=>$('.issues')?.childElementCount===6,'matching row')
  check($('.issues [aria-current=true] .pass'),'selecting a match reveals its row')
  $('.filter .switch button')!.click()
  await wait(()=>$('.issues')?.childElementCount===3,'filtered')
  $('.issues button:last-child')!.click()
  await wait(()=>$('.details p')?.textContent?.includes('mm apart'),'move')
  click('Detail')
  await wait(()=>document.querySelectorAll('.detail-frame canvas').length===2,'detail mode')
  check(document.querySelectorAll('.leaf .region').length===2,'magnifiers only mark selected reads')
  check($('.leaf.before .leaf-layer')?.style.left===$('.leaf.after .leaf-layer')?.style.left,'physical window for short move is synchronized')
  click('Check the corrected sample')
  await wait(()=>$('#result-heading')?.classList.contains('pass'),'corrected')
  check($('.issues')?.childElementCount===6,'corrected matched after automated recheck')
  check(!$('#proof')?.textContent?.includes('example.org/tea/'),'decoded message absent from visible text')
  check(!performance.getEntriesByType('resource').some(e=>/^https?:/.test(e.name)&&new URL(e.name).origin!==location.origin),'no external fetches')
}
run().then(()=>{document.body.textContent=JSON.stringify({ok:true,results})})
  .catch(e=>{document.body.textContent=JSON.stringify({ok:false,error:e.message,results})})
