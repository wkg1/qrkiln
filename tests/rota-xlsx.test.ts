import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {strToU8,zipSync} from 'fflate'
import {readRotaWorkbook} from '../src/rota/xlsx'
import {fromCSV} from '../src/rota/model'

// Node 24 has DecompressionStream but no XML DOM. For the worksheet tests
// set QRKILN_XML_DOM to a local @xmldom/xmldom installation, outside the app.
if(typeof DOMParser==='undefined'&&process.env.QRKILN_XML_DOM){
  globalThis.DOMParser=createRequire(import.meta.url)(process.env.QRKILN_XML_DOM).DOMParser
}
const dom={skip:typeof DOMParser==='undefined'?'Needs DOMParser or QRKILN_XML_DOM':false}
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg='http://schemas.openxmlformats.org/package/2006/relationships'
const input='xl/worksheets/sheet2.xml'
const types='[Content_Types].xml'
const book='xl/workbook.xml'
const links='xl/_rels/workbook.xml.rels'
function inline(ref:string,s:string){
  return '<c r="'+ref+'" t="inlineStr"><is><t>'+s+'</t></is></c>'
}
function fixture(extra='',zh=false){
  const cols=zh?['姓名','周一','周二','周三','周四','周五','周六','周日']:['name','Mon','Tue','Wed','Thu','Fri','Sat','Sun']
  const first=cols.map((s,i)=>inline('ABCDEFGH'[i]+'1',s)).join('')
  return {
    [types]:strToU8('<Types/>'),
    [book]:strToU8('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+(zh?'排班':'Schedule')+
      '" r:id="rId2"/><sheet name="Week" r:id="rId1"/></sheets></workbook>'),
    [links]:strToU8('<Relationships xmlns="'+pkg+'"><Relationship Id="rId2" Type="'+rel+
      '/worksheet" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="s" Type="'+rel+
      '/sharedStrings" Target="sharedStrings.xml"/></Relationships>'),
    'xl/sharedStrings.xml':strToU8('<sst xmlns="'+main+'"><si><r><t>A&amp;B, </t></r><r><t>"兰"</t></r></si></sst>'),
    [input]:strToU8('<worksheet xmlns="'+main+'"><sheetData><row r="1">'+first+'</row>'+
      '<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="str"><v>8-16</v></c><c r="C2" s="2"/></row>'+
      '<row r="3"/><row r="21">'+inline('A21','@Sam')+inline('H21','22-6')+'</row>'+extra+'</sheetData></worksheet>'),
    'xl/worksheets/sheet1.xml':strToU8('<worksheet><f>1+1</f></worksheet>'),
  }
}

test('Workbook limits reject malformed, oversized, duplicate and active archives before DOM parsing',async()=>{
  for(const bytes of [new Uint8Array(),new Uint8Array(1024*1024+1),zipSync({'xl/vbaProject.bin':new Uint8Array()}),
    zipSync({'../xl/workbook.xml':new Uint8Array()}),zipSync({'a':new Uint8Array(),'A':new Uint8Array()}),
    zipSync({[types]:new Uint8Array(512*1024+1)}),zipSync({[types]:strToU8('macroEnabled')}),
    zipSync({[book]:strToU8('<!DOCTYPE x [<!ENTITY e "bad">]><workbook/>'),[types]:strToU8('<Types/>')})]){
    await assert.rejects(readRotaWorkbook(bytes))
  }
})

test('Workbook extraction stops when actual output exceeds its declared size and checks CRC',async()=>{
  const bytes=zipSync({[types]:new Uint8Array(100000)})
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const directory=view.getUint32(bytes.length-6,true)
  view.setUint32(directory+24,1,true)
  await assert.rejects(readRotaWorkbook(bytes),/limit/)
  view.setUint32(directory+24,100000,true)
  view.setUint32(directory+16,0,true)
  await assert.rejects(readRotaWorkbook(bytes),/Corrupt/)
})

test('Rota reads only the first logical sheet, preserving blanks, rich text, CSV quoting and Sunday shifts',dom,async()=>{
  for(const zh of [false,true]){
    const bytes=zipSync(fixture('<row r="22"><c r="I22" t="n"/></row>',zh),{level:zh?0:6})
    const csv=await readRotaWorkbook(bytes)
    assert.ok(csv.startsWith(zh?'"姓名","周一"':'"name","Mon"'))
    assert.equal(csv.trim().split('\r\n').length,21)
    assert.ok(csv.includes('"A&B, ""兰""","8-16"'))
    const result=fromCSV(csv,'2027-01-04',1)
    assert.deepEqual(result.staff.map(p=>p.name),['A&B, "兰"','@Sam'])
    assert.equal(result.staff[0].days[0],'08:00-16:00')
    assert.equal(result.staff[1].days[6],'22:00-06:00')
  }
})

test('Rota rejects excess data, formulas with cached values, links, duplicate addresses and ambiguous cell types',dom,async()=>{
  for(const cell of [inline('I4','another day'),inline('A22','another person'),
    '<c r="A4"><f>1+1</f><v>2</v></c>','<hyperlink ref="A4"/>',inline('B4','8-10')+inline('B4','10-12'),
    '<c r="A4" t="s"><v>92</v></c>','<c r="A4"><v>44245</v></c>',inline('A4','A&#10;B'),
    '<c r="I4">extra</c>','<c r="A4" t="str"><v>line_x000D_break</v></c>']){
    const row=cell.includes('A22')?'22':'4'
    await assert.rejects(readRotaWorkbook(zipSync(fixture('<row r="'+row+'">'+cell+'</row>'))))
  }
})

test('Rota rejects wrong worksheets, external relationships and XML processing instructions',dom,async()=>{
  for(const [part,from,to] of [[book,'Schedule','Not Schedule'],[links,'Target="/xl/','TargetMode="External" Target="/xl/'],
    [links,'/xl/worksheets/','https://example.org/'],[input,'<worksheet','<?xml-stylesheet href="file.xml"?><worksheet']]){
    const files:Record<string,Uint8Array>=fixture()
    files[part]=strToU8(new TextDecoder().decode(files[part]).replace(from,to))
    await assert.rejects(readRotaWorkbook(zipSync(files)))
  }
})
