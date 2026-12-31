// A narrow reader for the Rota input sheet. No spreadsheet runtime, link
// resolver, HTML rendering or formula evaluation is involved.
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg='http://schemas.openxmlformats.org/package/2006/relationships'
const invalid='Use the original Rota XLSX template with Schedule or 排班 first.'
const limit='Workbook exceeds the size or complexity limit.'
const utf8=new TextDecoder('utf-8',{fatal:true})

function check(ok:unknown,message=invalid):asserts ok{
  if(!ok)throw new Error(message)
}

function crc32(data:Uint8Array){
  let value=0xffffffff
  for(const byte of data){
    value^=byte
    for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0)
  }
  return (~value)>>>0
}

// Bound the central directory before opening any member. ZIP64, split
// archives, duplicate paths and encrypted parts aren't template formats.
function archive(data:Uint8Array){
  check(data.length<=1024*1024,limit)
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const u16=(n:number)=>view.getUint16(n,true),u32=(n:number)=>view.getUint32(n,true)
  let end=data.length-22
  while(end>=Math.max(0,data.length-65557)&&u32(end)!==0x06054b50)end--
  check(end>=0&&u32(end)===0x06054b50&&end+22+u16(end+20)===data.length)
  const count=u16(end+10),start=u32(end+16)
  check(!u32(end+4)&&count===u16(end+8)&&start+u32(end+12)===end)
  check(count<=96,limit)
  const parts=new Map<string,()=>Promise<Uint8Array>>()
  const paths=new Set<string>()
  let total=0,pos=start
  for(let i=0;i<count;i++){
    check(pos+46<=end&&u32(pos)===0x02014b50)
    const size=u32(pos+24),packed=u32(pos+20),offset=u32(pos+42),method=u16(pos+10)
    const crc=u32(pos+16),flags=u16(pos+8),length=u16(pos+28)
    check((total+=size)<=8*1024*1024&&length<=256,limit)
    const name=utf8.decode(data.subarray(pos+46,pos+46+length))
    pos+=46+length+u16(pos+30)+u16(pos+32)
    check(pos<=end&&!(flags&1)&&(method===0||method===8))
    check(name&&!paths.has(name.toLowerCase())&&!/(^\/|\\|:|\.\.|[\x00-\x1f])/.test(name))
    paths.add(name.toLowerCase())
    check(!/\.bin$|vbaProject|macrosheets|externalLinks|activeX|embeddings/i.test(name),
      'Macros, embedded files and external data are unsupported.')
    check(offset+30<=start&&u32(offset)===0x04034b50&&u16(offset+6)===flags&&u16(offset+8)===method)
    const header=offset+30,body=header+u16(offset+26)+u16(offset+28)
    check(body+packed<=start&&utf8.decode(data.subarray(header,header+u16(offset+26)))===name)
    parts.set(name,async()=>{
      check(size<=512*1024,limit)
      const bytes=data.subarray(body,body+packed)
      if(method===0){
        check(bytes.length===size&&crc32(bytes)===crc)
        return bytes
      }
      // A forged declared size must not cause an unbounded inflation. Read
      // chunks and cancel on the first byte beyond the allocated buffer.
      const out=new Uint8Array(size)
      const reader=new Blob([bytes.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      let used=0
      try{
        for(;;){
          const {value,done}=await reader.read()
          if(done)break
          check(used+value.length<=size,limit)
          out.set(value,used)
          used+=value.length
        }
      }finally{await reader.cancel().catch(()=>{})}
      check(used===size&&crc32(out)===crc,'Corrupt workbook data.')
      return out
    })
  }
  check(pos===end)
  return parts
}

function xml(bytes:Uint8Array,root:string,ns=main){
  const source=utf8.decode(bytes)
  // XML declarations are harmless. Reject DTDs, entities, stylesheets
  // and other processing instructions before handing anything to the DOM.
  check(!/<[!?]/.test(source.replace(/^\s*<\?xml\s[^?]*\?>/,'')),'Unsupported XML declaration.')
  check((source.match(/</g)?.length??0)<=16000,limit)
  const doc=new DOMParser().parseFromString(source,'application/xml')
  const el=doc.documentElement
  check(el?.namespaceURI===ns&&el.localName===root&&!doc.getElementsByTagNameNS('*','parsererror').length)
  return el
}

function children(el:Element,name:string,namespace=main){
  return Array.from(el.childNodes).filter((node):node is Element=>
    node.nodeType===1&&(node as Element).namespaceURI===namespace&&(node as Element).localName===name)
}

function text(el:Element){
  check(!el.getElementsByTagName('*').length)
  return el.textContent??''
}

function unescapeExcel(value:string){
  // A single pass preserves a literal escape written as _x005F_xHHHH_.
  return value.replace(/_x([0-9a-f]{4})_/gi,(_,hex:string)=>String.fromCharCode(parseInt(hex,16)))
}

function literal(el:Element){
  const plain=children(el,'t'),runs=children(el,'r')
  check(plain.length<=1&&!(plain.length&&runs.length))
  check(plain.length||runs.length||!el.textContent?.trim(),'Unsupported text cell.')
  const value=plain.length?text(plain[0]):runs.map(run=>{
    const ts=children(run,'t')
    check(ts.length===1)
    return text(ts[0])
  }).join('')
  return unescapeExcel(value)
}

function cellValue(cell:Element,strings:string[]){
  const type=cell.getAttribute('t'),values=children(cell,'v'),inline=children(cell,'is')
  check(values.length<=1&&inline.length<=1)
  for(const node of Array.from(cell.childNodes)){
    check(node===values[0]||node===inline[0]||(node.nodeType===3&&!node.textContent?.trim()),
      'Only static text cells are supported on the input sheet.')
  }
  if(type==='inlineStr'){
    check(!values.length)
    return inline.length?literal(inline[0]):''
  }
  check(!inline.length)
  const value=values.length?text(values[0]):''
  if(!value)return ''
  if(type==='s'){
    check(/^\d+$/.test(value)&&Number(value)<strings.length,'Invalid shared string reference.')
    return strings[Number(value)]
  }
  check(type==='str','Use text cells for names and shifts. Excel dates and numbers are unsupported.')
  return unescapeExcel(value)
}

function toRows(sheet:Element,strings:string[]){
  const grids=children(sheet,'sheetData')
  check(grids.length===1)
  for(const tag of ['f','hyperlink','mergeCell','oleObject','drawing']){
    check(!sheet.getElementsByTagNameNS('*',tag).length,'Remove formulas, links, merged cells and objects from the input sheet.')
  }
  const rows=Array.from({length:21},()=>Array<string>(8).fill(''))
  const used=new Set<string>()
  const seenRows=new Set<string>()
  for(const row of children(grids[0],'row')){
    const n=row.getAttribute('r')
    check(n&&/^[1-9]\d{0,6}$/.test(n)&&!seenRows.has(n))
    seenRows.add(n)
    for(const cell of children(row,'c')){
      const ref=cell.getAttribute('r')??''
      const match=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(ref)
      check(match&&match[2]===n&&!used.has(ref),'Invalid or repeated cell address.')
      used.add(ref)
      const value=cellValue(cell,strings)
      if(!value)continue
      check(/^[A-H]$/.test(match[1])&&Number(n)<=21,'Move all input into A1:H21. The limit is 20 staff.')
      check(value.length<=128&&!/[\x00-\x1f]/.test(value),'Use short, single-line text in each cell.')
      rows[Number(n)-1][ref.charCodeAt(0)-65]=value
    }
  }
  check(sheet.getElementsByTagNameNS('*','c').length===used.size)
  check(rows[0].every(s=>s.trim()),'Keep the eight column headings in row 1.')
  return rows.map(row=>row.map((s,i)=>{
    // Match the reversible spreadsheet escaping used by model.fromCSV.
    const v=i===0&&/^[\p{Z}\p{Cf}]*['=+\-@＝＋－＠]/u.test(s.trim())?"'"+s.trim():s
    return '"'+v.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')+'\r\n'
}

/** Read only static text from the template's first worksheet. The preview
 * and instruction sheets may contain formulas or links and stay unopened. */
export async function readRotaWorkbook(data:Uint8Array):Promise<string>{
  const parts=archive(data)
  const get=(path:string)=>{
    const open=parts.get(path)
    check(open)
    return open()
  }
  const types=await get('[Content_Types].xml')
  check(!/macroEnabled|vbaProject|externalLink/i.test(utf8.decode(types)),'Use a macro-free XLSX file.')
  const workbook=xml(await get('xl/workbook.xml'),'workbook')
  const sheets=children(workbook,'sheets')
  check(sheets.length===1)
  const first=children(sheets[0],'sheet')[0]
  check(first&&['Schedule','排班'].includes(first.getAttribute('name')??''))
  check(!first.hasAttribute('state')||first.getAttribute('state')==='visible')
  const id=first.getAttributeNS(rel,'id')
  const relationships=xml(await get('xl/_rels/workbook.xml.rels'),'Relationships',pkg)
  const links=children(relationships,'Relationship',pkg)
  const selected=links.filter(link=>link.getAttribute('Id')===id)
  check(id&&selected.length===1&&selected[0].getAttribute('Type')===rel+'/worksheet')
  function target(link:Element,kind:RegExp){
    check(!link.hasAttribute('TargetMode')||link.getAttribute('TargetMode')==='Internal')
    const to=link.getAttribute('Target')??''
    const path=to.startsWith('/')?to.slice(1):'xl/'+to
    check(kind.test(path))
    return path
  }
  const path=target(selected[0],/^xl\/worksheets\/sheet\d+\.xml$/)
  const sst=links.filter(link=>link.getAttribute('Type')===rel+'/sharedStrings')
  check(sst.length<=1)
  const strings=sst.length?children(xml(await get(target(sst[0],/^xl\/sharedStrings\.xml$/)),'sst'),'si').map(literal):[]
  return toRows(xml(await get(path),'worksheet'),strings)
}
