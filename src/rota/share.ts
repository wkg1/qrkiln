import {dateAt, monday, validate} from './model'
import type {Person,Plan} from './model'

export const home='https://wkg1.github.io/qrkiln/rota.html'
export const sponsor='https://app.royalty.dev/wkg1/qrkiln'
export const release='https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0'
export const offline='https://github.com/wkg1/qrkiln/releases/download/rota-v1.1.0/QRKiln-Rota-1.1.0.html'
export type Sheet={plan:Plan, base:Plan|null}
export function identifier(){
  return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')
}
export const off=()=>Array<string>(7).fill('')
export const hasWork=(s:Person)=>s.days.some(Boolean)
export function changes(p:Person,prior:string[]|null){
  return p.days.filter((s,i)=>prior!==null&&s!==prior[i]).length
}
export function before(base:Plan|null,id:string){
  return base?(base.staff.find(s=>s.id===id)?.days??off()):null
}
export function sample(zh:boolean,week=dateAt(monday(new Date),7)):Sheet{
  const a='07:00-15:00',b='12:00-20:00',c='16:00-23:00',d='10:00-16:00',e='18:00-01:00',o=''
  const rows=[[a,a,o,b,b,d,o],[b,b,c,o,o,e,e],[c,o,a,a,a,o,d],[o,d,d,c,c,c,o],[d,c,b,o,d,o,a]]
  const staff=(zh?['阿岚','小林','阿南','安琪','周宁']:['Mira','Theo','June','Luca','Olive']).map((name,i)=>({id:identifier(),name,days:rows[i]}))
  const old=staff.map(p=>({...p,days:[...p.days]}))
  old[0].days[3]=d
  old[0].days[5]=o
  old[1].days[5]=c
  return {plan:{staff,revision:2,week},base:{staff:old,week,revision:1}}
}

// A phone receives only this row's times, revision, random calendar key and date.
// Use a fixed length representation so inputs can be bounded before parsing.
function encode(days:string[]){
  return days.map(day=>day?day.replace(/\D/g,''):'--------').join('')
}
function decode(s:string){
  if(s.length!==56)throw Error('Bad length')
  return s.match(/.{8}/g)!.map(x=>x==='--------'?'':x.replace(/^(\d\d)(\d\d)(\d\d)(\d\d)$/,'$1:$2-$3:$4'))
}
export function personalLink(plan:Plan,p:Person,base:Plan|null,zh:boolean){
  if(!/^[0-9a-f]{16}$/.test(p.id))throw Error('Bad key')
  const prev=before(base,p.id)
  return home+'#r1.'+[zh?'zh':'en',plan.week,plan.revision,p.id,encode(p.days),...(prev&&changes(p,prev)?[encode(prev)]:[])].join('.')
}
export function readLink(hash:string):Sheet&{zh:boolean}{
  if(!/^#r1\.(zh|en)\.\d{4}-\d\d-\d\d\.[1-9]\d{0,3}\.[a-f0-9]{16}\.(?:[0-9-]{56})(?:\.[0-9-]{56})?$/.test(hash))throw Error('Bad link')
  const [,lang,week,rev,id,days,old]=hash.split('.')
  const revision=Number(rev)
  const unpack=(s:string,revision:number)=>{
    const row=decode(s)
    const result=validate({week,revision,staff:[{id,name:'Shift',days:row}]})
    if(encode(result.staff[0].days)!==s)throw Error('Bad shift')
    return result
  }
  return {zh:lang==='zh',plan:unpack(days,revision),base:old?unpack(old,revision-1):null}
}

export function checkSheet(raw:unknown):Sheet{
  if(!raw||typeof raw!=='object'||!('plan' in raw)||!('base' in raw))throw Error('Bad file')
  function check(input:unknown){
    const {week,revision,staff}=validate(input)
    return {week,revision,staff:staff.map(({name,id,days})=>{
      if(!/^[0-9a-f]{16}$/.test(id))throw Error('Bad key')
      return {name,id,days}
    })}
  }
  const plan=check(raw.plan)
  const base=raw.base===null?null:check(raw.base)
  if(!base&&plan.revision!==1)throw Error('Missing earlier schedule')
  if(base&&(base.week!==plan.week||base.revision+1!==plan.revision||
    base.staff.some(p=>hasWork(p)&&!plan.staff.some(n=>n.id===p.id&&n.name===p.name))))throw Error('Invalid revision')
  return {plan,base}
}
export function matchCSV(rows:Plan,sheet:Sheet,mode:'start'|'compare'):Sheet{
  const plan=sheet.plan
  const compare=mode==='compare'
  const staff=rows.staff.map(p=>{
    const found=compare&&plan.staff.find(x=>x.name===p.name)
    return {...p,id:found?found.id:identifier()}
  })
  if(compare&&plan.staff.some(p=>hasWork(p)&&!staff.some(x=>p.id===x.id)))throw Error('Missing staff')
  if(compare){
    const rank=(p:Person)=>plan.staff.findIndex(r=>r.id===p.id)
    const position=(p:Person)=>rank(p)<0?plan.staff.length:rank(p)
    staff.sort((a,b)=>position(a)-position(b))
  }
  return checkSheet({plan:{week:plan.week,revision:compare?plan.revision+1:1,staff},base:compare?plan:null})
}
