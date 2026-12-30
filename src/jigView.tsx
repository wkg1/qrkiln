import {useEffect,useRef} from 'preact/hooks'
import {useCopy} from './locale'
import type {Jig,JigPage} from './jig'
import {paintPaths} from './art'
import type {Plan} from './types'

/** This guide is never part of the SVG. In particular a dashed outline is an
 * empty position, not a registration mark sent to a machine. */
export function JigView({page,jig,plans,art}:{page:JigPage,jig:Jig,plans:Plan[],art:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  const t=useCopy()
  useEffect(()=>{
    const c=ref.current
    const ctx=c?.getContext('2d')
    if(!c||!ctx)return
    const span=1300,border=86
    const k=(span-2*border)/Math.max(jig.width,jig.height)
    const left=(span-jig.width*k)/2,top=(span-jig.height*k)/2
    c.width=c.height=span
    ctx.fillStyle='#262b29'
    ctx.fillRect(0,0,span,span)
    ctx.save()
    ctx.translate(left,top)
    const w=k*jig.width,h=k*jig.height
    ctx.fillStyle='#333936'
    ctx.fillRect(0,0,w,h)
    ctx.lineWidth=2
    const interval=[1,2,5,10,20,25,50,100,200].find(x=>x*k>60)??200
    ctx.beginPath()
    for(let x=interval*k;x<w-.1;x+=interval*k){ctx.moveTo(x,0);ctx.lineTo(x,h)}
    for(let y=interval*k;y<h-.1;y+=interval*k){ctx.moveTo(0,y);ctx.lineTo(w,y)}
    ctx.strokeStyle='#424944'
    ctx.stroke()
    ctx.strokeStyle='#91968c'
    ctx.strokeRect(0,0,w,h)
    ctx.fillStyle='#d7dfd4'
    ctx.textBaseline='middle'
    ctx.font='500 37px "Plex Mono", monospace'
    ctx.textAlign='center'
    ctx.fillText(jig.width+' mm',w/2,-42)
    ctx.save()
    ctx.rotate(-Math.PI/2);ctx.fillText(jig.height+' mm',-h/2,-42)
    ctx.restore()
    ctx.lineWidth=8
    ctx.strokeStyle='#ffce35'
    ctx.beginPath()
    ctx.moveTo(-7,28);ctx.lineTo(-7,-7);ctx.lineTo(28,-7)
    ctx.stroke()
    const bySlot=new Map(page.slots.map(s=>[s.slot,s]))
    const maxW=Math.max(...plans.map(p=>p.width)),maxH=Math.max(...plans.map(p=>p.height))
    for(let row=0;row<jig.rows;row++)for(let col=0;col<jig.columns;col++){
      const id=1+row*jig.columns+col
      const s=bySlot.get(id)
      const cx=k*(jig.firstX+jig.pitchX*col),cy=k*(jig.firstY+jig.pitchY*row)
      const width=(s?.width??maxW)*k,height=(s?.height??maxH)*k
      const side=Math.min(width,height)
      ctx.save()
      ctx.translate(cx,cy)
      if(!s){
        ctx.beginPath()
        ctx.roundRect(-width*.48,-height*.48,width*.96,height*.96,side*.09)
        ctx.setLineDash([side*.08,side*.065])
        ctx.strokeStyle='#87908a'
        ctx.lineWidth=Math.min(4,side*.024)
        ctx.stroke()
        ctx.fillStyle='#8b978d'
        ctx.fillRect(-side*.065,-side*.008,side*.13,side*.016)
      }else{
        const p=plans[s.index]
        ctx.save()
        ctx.translate(-width/2,-height/2)
        ctx.scale(k,k)
        ctx.fillStyle=art?'#fdfdf9':'#ffcf36'
        paintPaths(ctx,p.body);ctx.fill('evenodd')
        if(art){
          ctx.fillStyle='#131614'
          paintPaths(ctx,p.marks);ctx.fill('evenodd')
        }
        ctx.restore()
        if(!art){
          ctx.fillStyle='#20231f'
          const offset=p.shape==='keytag'?.074*height:p.shape==='arch'?.05*height:0
          const font=side*.30
          ctx.font='800 '+font+'px Manrope, sans-serif'
          ctx.fillText(String(s.index+1).padStart(2,'0'),0,offset)
        }
      }
      ctx.restore()
    }
    ctx.restore()
  },[jig,page,plans,art])
  return <canvas ref={ref} role="img" aria-label={t('夹具俯视图，黄色角标为左上原点。槽位详见下方对照表。','Fixture seen from above. Yellow corner marks the top left. See the slot list for positions.')} />
}
