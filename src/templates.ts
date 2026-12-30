import {example,groupExample} from './inputs'
import type {Multiple,Single} from './inputs'
import {defaults,PALETTES} from './plan'
import type {Settings} from './types'

interface Setup {many:boolean, single:Single, multi:Multiple, settings:Settings}

/** Query strings may select a built-in example, never supply input data. */
export function template(name:string|null):Setup {
  const setup:Setup={many:false,single:{...example},multi:{...groupExample},settings:{...defaults}}
  if(name==='tables'){
    setup.many=true
    setup.multi.mode='series'
    setup.settings.width=47
  }else if(name==='guest'){
    setup.single={...example,type:'wifi',network:'Example Guest',password:'example-only',label:'GUEST WI-FI'}
    setup.settings={...defaults,shape:'arch',width:68,paper:PALETTES[2][0],ink:PALETTES[2][1]}
  }else if(name==='inventory'){
    setup.many=true
    setup.multi={...groupExample,mode:'series',pattern:'BIN-{n}',caption:'BIN {n}',qty:20,pad:3}
    setup.settings={...defaults,shape:'tile',width:40,paper:PALETTES[3][0],ink:PALETTES[3][1]}
  }
  return setup
}
