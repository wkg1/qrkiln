import type {Hit} from './proofCore'

/** Physical dimensions of the visible, rotated PDF page in millimeters. */
export type SheetSize={width:number;height:number}
export type RevisionInput={
  pages:number
  sizes:readonly SheetSize[]
  hits:readonly Hit[]
  limited:readonly number[]
}
export type Tolerance=0.5|1|2|5
export type Change='same'|'changed'|'moved'|'missing'|'added'|'unsupported'
/** Original zero-based scan index, PDF page number and center in mm from top left. */
export type Spot={index:number;page:number;x:number;y:number}
export type RevisionRow={status:Change;before:Spot|null;after:Spot|null}
export type SheetChange={page:number;before:SheetSize|null;after:SheetSize|null}
export interface Revision {
  ok:boolean
  tolerance:Tolerance
  beforePages:number
  afterPages:number
  beforeCount:number
  afterCount:number
  beforeLimited:number[]
  afterLimited:number[]
  counts:Record<Change,number>
  entries:RevisionRow[]
  pageChanges:SheetChange[]
}
