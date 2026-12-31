import type {PageBox} from './proofCore'
import type {SheetSize} from './revisionTypes'

export const TALLY_FORMATS=['Code128','QRCode','DataMatrix','EAN13'] as const
export type TallyFormat=typeof TALLY_FORMATS[number]
export type TallyMode='manifest'|'unique'
export type TallyQuality='normal'|'fine'
export const linearBarcode=(f:TallyFormat)=>f==='Code128'||f==='EAN13'
export const TALLY_LIMITS={
  files:50,bytes:256*1024*1024,pages:2000,perFile:2000,perPage:500,reads:10000,manifestBytes:2*1024*1024,
} as const
export interface TallyHit {page:number; text:string; box:PageBox}
export interface TallyScan {
  pages:number
  hits:TallyHit[]
  limited:number[]
  sizes:SheetSize[]
}
export type TallyFile={scan:TallyScan;error?:never}|{scan:null;error:string}
export interface TallyExpected {code:string; qty:number; row:number}
/** All ordinals displayed in reports start at 1. Never put the raw code or filename in these structures. */
export type TallyStatus='match'|'short'|'over'|'missing'|'unexpected'|'unsupported'|'unique'|'repeat'
export interface TallyLocation {file:number; page:number; hit:number}
export interface TallyGroup {
  id:number; status:TallyStatus; row:number|null; expected:number|null; actual:number; locations:TallyLocation[]
}
export interface TallyFileSummary {
  file:number; pages:number; reads:number; limited:number[]; empty:number[]; failed:boolean
}
export interface TallyResult {
  mode:TallyMode
  ok:boolean
  complete:boolean
  files:TallyFileSummary[]
  pages:number
  reads:number
  expected:number|null
  /** Missing units and excess units exclude unsupported reads. */
  missing:number|null
  excess:number
  unsupported:number
  groups:TallyGroup[]
  counts:Record<TallyStatus,number>
}
export const TALLY_ERRORS=['size','encoding','empty','header','columns','csv','quantity','code','duplicate','limit','input','files','pages','reads'] as const
export type TallyError=typeof TALLY_ERRORS[number]
export class TallyFailure extends Error {
  constructor(readonly code:TallyError,readonly row=0,readonly previous=0){
    super(code)
    this.name='TallyFailure'
  }
}
