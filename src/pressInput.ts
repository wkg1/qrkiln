import {parseList} from './batch'
import type {PressItem,PressOptions} from './pressTypes'

export const PRESS_DEFAULTS:PressOptions={mm:26,dpi:600,level:'Q',paper:'a4',prefix:'chapter',start:1}
export const PRESS_LIMIT=256*1024
export const MIN_PITCH=0.3
const invalidText=/[\u0000-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2066-\u2069\ufeff\ufffd\ud800-\udfff]/u
const encoder=new TextEncoder()

type InputIssue='size'|'settings'|'prefix'|'start'|'url'|'long'|'caption'|'formula'|'encoding'
export class PressInputError extends Error {
  constructor(readonly code:InputIssue, readonly row=0){
    super(code)
    this.name='PressInputError'
  }
}

export function readPressFile(bytes:Uint8Array){
  if(bytes.byteLength>PRESS_LIMIT) throw new PressInputError('size')
  try{
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
    if(text.includes('\0')) throw new Error()
    return text
  }catch{throw new PressInputError('encoding')}
}

/** Shared by Press and the expected list in Proof. Compare links literally.
 * Escapes like %0A may be part of a message in the query string. */
export function validPressUrl(url:string){
  if(!/^https?:\/\/[^/?#]/i.test(url)||/[\s\\<>"]/.test(url)||invalidText.test(url)||/^https?:\/\/[^/?#]*@/i.test(url)||/%(?![a-f0-9]{2})/i.test(url))return false
  try{
    const u=new URL(url)
    return !!u.hostname&&!u.username&&!u.password
  }catch{return false}
}

export function validPressLabel(label:string){
  return !invalidText.test(label)&&[...label].length<=96
}

/** The downloadable CSV is an explicit URL index. It must be safe to open in
 * a spreadsheet and remain one record per printed code. No automatic repairs. */
export function pressItems(text:string, opts:PressOptions):PressItem[]{
  if(text.length>PRESS_LIMIT||encoder.encode(text).length>PRESS_LIMIT) throw new PressInputError('size')
  if(!/^[A-Za-z][A-Za-z0-9_-]{0,15}$/.test(opts.prefix)) throw new PressInputError('prefix')
  if(!Number.isSafeInteger(opts.start)||opts.start<1||opts.start>9999) throw new PressInputError('start')
  if(!Number.isInteger(opts.mm*10)||opts.mm<12||opts.mm>60||![300,600].includes(opts.dpi)
    ||!['M','Q','H'].includes(opts.level)||!['letter','a4'].includes(opts.paper)) throw new PressInputError('settings')
  const rows=parseList(text)
  if(opts.start+rows.length-1>9999) throw new PressInputError('start')
  const width=String(opts.start+rows.length-1).length>3?4:3
  const positions=new Map<string,number>()
  return rows.map(({payload:url,label},i)=>{
    const row=i+1
    if(encoder.encode(url).length>512) throw new PressInputError('long',row)
    if(!validPressUrl(url)) throw new PressInputError('url',row)
    if(!validPressLabel(label)) throw new PressInputError('caption',row)
    // Include fullwidth spreadsheet prefixes. CSV quoting alone is not a defense.
    if(/^[\p{Z}\p{Cf}]*[=+\-@＝＋－＠]/u.test(label)) throw new PressInputError('formula',row)
    const number=opts.start+i
    const firstRow=positions.get(url)
    if(!firstRow) positions.set(url,row)
    return {row,number,stem:opts.prefix+'-'+String(number).padStart(width,'0'),url,label,firstRow}
  })
}

export function csvTable(rows:readonly (readonly (string|number)[])[]){
  return '\uFEFF'+rows.map(row=>row.map(cell=>{
    const v=String(cell)
    return /[,"\n\r]|^\s|\s$/.test(v)?'"'+v.replaceAll('"','""')+'"':v
  }).join(',')).join('\r\n')+'\r\n'
}
