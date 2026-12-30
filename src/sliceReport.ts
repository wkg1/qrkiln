import {dimensionsFor,onBed} from './plates'
import type {Job,Settings} from './types'
import type {inspectSlice,Target} from './sliceScan'

export type Inspection=Awaited<ReturnType<typeof inspectSlice>>

export function expectedSheets(jobs:Job[],settings:Settings,bed:number):Target[][]{
  const sizes=dimensionsFor(jobs,settings)
  return onBed(sizes,bed).map(items=>items.map(({index,x,y})=>({
    index, x:jobs.length===1?0:x, y:jobs.length===1?0:y, ...sizes[index],payload:jobs[index].payload
  })))
}

/** A pure translation can be compensated for. Per-tag moves and rotations
 * change the order or footprint and are intentionally unsupported. */
export function offsetSheet(sheet:Target[],bed:number,centered:boolean){
  if(!centered||sheet.length===0)return sheet
  const left=Math.min(...sheet.map(s=>s.x)),right=Math.max(...sheet.map(s=>s.x+s.width))
  const bottom=Math.min(...sheet.map(s=>s.y)),top=Math.max(...sheet.map(s=>s.y+s.height))
  const dx=(bed-right-left)/2,dy=(bed-top-bottom)/2
  return sheet.map(s=>({...s,x:s.x+dx,y:s.y+dy}))
}

export function assess(result:Inspection,settings:Settings) {
  const {layers,tools,baseTools,rows}=result
  const z=layers.at(-1)??0
  const expected=Number((settings.base+settings.relief).toFixed(3))
  const heightRisk=Math.abs(z-expected)>.005 || !!result.above.length
  const checkTools=baseTools.length!==1 || tools.length!==1 || baseTools[0]===tools[0]
  const matched=rows.filter(r=>r.match==='ok').length
  const issues=rows.length-matched
  return {z,expected,heightRisk,checkTools,matched,issues,
    review:!!(issues||heightRisk||checkTools||result.estimatedWidth||result.noBase.length||!rows.length)}
}

// Only numeric positions, tool identifiers, and fixed diagnostic codes.
// Customer labels, QR values, file names and machine comments stay out.
export function sliceCsv(result:Inspection,settings:Settings,page:number) {
  const {expected,z}=assess(result,settings)
  const tools=(ids:number[])=>ids.map(n=>'T'+n).join(' ')
  const lines=['plate,row,scan,top_matches,stack_matches,base_tools,relief_tools,relief_layers,expected_top_mm,observed_relief_top_mm,width_estimated,base_present,above_design']
  for(const row of result.rows){
    lines.push([page+1,row.index+1,row.match,+row.top,+row.stack,tools(result.baseTools),tools(row.tools),
      result.layers.length,expected,z||'',+result.estimatedWidth,+!result.noBase.includes(row.index),+result.above.includes(row.index)].join(','))
  }
  return new TextEncoder().encode(lines.join('\r\n')+'\r\n')
}
