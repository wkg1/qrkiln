/** The Press tool deliberately indexes public http(s) links, unlike the private tag planner. */
export type PressLevel='M'|'Q'|'H'
export type PressPaper='a4'|'letter'
export type PressLang='zh'|'en'

export interface PressOptions {
  /** Overall side, INCLUDING four white modules on each edge. */
  mm:number
  dpi:300|600
  level:PressLevel
  paper:PressPaper
  /** ASCII filename stem. */
  prefix:string
  start:number
}

export interface PressItem {
  row:number // one-based data row, excluding headings
  number:number // first item number plus row - 1
  stem:string // unique safe basename, no extension or folder
  url:string // exact validated URL
  label:string // chapter caption, may be empty
  firstRow?:number // if repeated, the first earlier row with this URL
}

export interface PressGrid {
  version:number
  modules:number // inner count, excludes 4+4 quiet zone
  total:number // includes quiet zone
  mm:number
  pitch:number // mm/module
  pixels:number // square PNG side
  pxPerModule:number
  effectiveDpi:number
  level:PressLevel
}

export interface PressCode {
  item:PressItem
  /** Row-major square matrix of 0/1, INNER modules only (no margin). */
  bits:Uint8Array
}
export interface PressPlan { grid:PressGrid; codes:PressCode[] }
