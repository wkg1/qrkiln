import {memo} from 'preact/compat'
import {pressSvg} from './pressArt'
import type {PressCode,PressGrid,PressLang} from './pressTypes'

/** Original two-ink coastal illustration. One large woodcut on the left,
 * a reader's QR on the right. Nothing decorative enters the artwork ZIP. */
function engraving() {
  let state=407
  const random=()=>((state=state*16807%2147483647)-1)/2147483646
  const f=(x:number)=>Number(x.toFixed(2))
  let air='',water='',shade='',rock='',sun=''
  for(let i=0;i<129;i++){
    const x=random()*385-35,y=random()*226+18
    air+='M'+f(x)+' '+f(y)+'l'+f(10+random()*75)+' '+f(random()-.5)+'l-'+f(random()*15+10)+' .3z'
  }
  for(let i=0;i<65;i++){
    const y=68+i*2.67
    sun+='M4 '+f(y)+'l210 -.7v'+f(.4+i*.013)+'z'
  }
  for(let i=0;i<310;i++){
    const y=246+random()*278,x=random()*415-58
    const w=(6+random()**2*70)*(1+(y-246)/330)
    const dy=-random()*3.5,h=1+(y-246)*.012
    water+='M'+f(x)+' '+f(y)+'q'+f(w*.66)+' '+f(dy*2-2)+' '+f(w)+' '+f(dy)+
      'q-'+f(w*.68)+' '+f(-dy+h)+' -'+f(w)+' '+f(-dy)+'z'
  }
  for(let i=0;i<97;i++){
    const x=210+random()*139,y=255+random()*131
    rock+='M'+f(x)+' '+f(y)+'l'+f(10+random()*29)+' -'+f(10+random()*18)+'l-5 8z'
  }
  for(let i=0;i<53;i++){
    shade+='M209 '+f(142+i*2.14)+'l78 -2v1.2z'
  }
  return {air,water,rock,shade,sun}
}
const hatch=engraving()
const ink='#162f43',blue='#35657a',paper='#f7eed9',gold='#ecae32'
const cliff='M365 212L341 223L326 218L318 228L295 221L280 244L231 246L217 262L190 264L179 282L147 294L124 314L94 320L63 355L28 356L-8 389V510H368Z'
const tower='M239 144L257 144L269 252L224 252Z'

export const Lighthouse=memo(function Lighthouse(){
  return <svg class="coast-print" viewBox="0 0 360 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <clipPath id="ink-sun"><circle cx="113" cy="152" r="80"/></clipPath>
      <clipPath id="ink-cliff"><path d={cliff}/></clipPath>
      <clipPath id="ink-house"><path d={tower}/></clipPath>
      <pattern id="wood-etch" x="0" y="0" width="9" height="7" patternUnits="userSpaceOnUse"><path d="M0 7L9 0M5 7L9 4M0 3L4 0" stroke={paper} stroke-width=".7" fill="none"/></pattern>
    </defs>
    <rect width="360" height="500" fill={paper}/>
    <path fill={blue} opacity=".29" d={hatch.air}/>
    <circle cx="113" cy="152" r="80" fill={gold}/>
    <path fill={paper} d={hatch.sun} clip-path="url(#ink-sun)" opacity=".84"/>
    <path fill={paper} d="M0 122L105 126L19 128ZM14 139L176 137L40 143ZM68 205L220 197L145 203L203 205Z"/>
    <path fill={ink} d="M95 95q10-3 20 3q7-10 29-9q-20 3-27 14q-7-7-22-8M133 67q9-2 15 1q5-6 16-7q-10 4-15 11q-6-5-16-5M40 164q12-3 21 1q6-7 25-8q-16 4-24 12q-7-4-22-5M284 89q6-2 12 1q6-5 17-6q-12 4-17 10q-5-4-12-5"/>
    <path fill={blue} d="M-2 208L24 214L44 210L66 229L93 226L131 238L176 227L197 230L228 215L244 226L290 213L360 182V336H-4Z"/>
    <path fill={paper} d="M0 218L39 222L56 236L90 235L53 241L26 238L0 233ZM161 238L205 228L238 232L245 246L203 242Z"/>
    <rect x="0" y="242" width="360" height="259" fill={ink}/>
    <path fill={blue} d="M0 244H360V278L283 267L213 279L154 277L85 301L24 291L0 298ZM0 308L71 302L132 293L201 294L95 316L68 310L0 331ZM74 390L149 367L205 383L278 363L352 390L359 468L300 452L138 448Z"/>
    <path fill={paper} d="M0 241H360V243L238 245L17 244ZM44 251L112 247L170 249L121 252L137 254L96 257L137 260L88 264L135 268L71 269L90 264L66 263L88 257L75 255L111 253Z"/>
    <path fill={gold} d="M90 276L154 272L117 277L130 279L54 283ZM73 290L161 284L96 291L111 294L38 296ZM11 305L90 300L66 305Z"/>
    <path fill={paper} d={hatch.water} opacity=".8"/>
    <g fill={ink} stroke={ink} stroke-width="2" stroke-linejoin="round">
      <path fill={paper} d={tower}/>
      <path d="M230 196L264 195L262 177L234 179ZM227 232L266 230L265 215L229 216Z" clip-path="url(#ink-house)"/>
      <path fill={blue} opacity=".8" d="M250 145L256 145L269 251H255Z"/>
      <path fill={ink} stroke="none" clip-path="url(#ink-house)" d={hatch.shade} opacity=".52"/>
      <path d="M229 138H267L258 150H238ZM228 116L248 104L268 116Z"/>
      <path d="M235 116H261V136H235Z" fill={gold}/>
      <path d="M246 116V137M256 116V137M241 116V137M248 105V94M228 139V128H269V139M233 138V128M264 128V138" fill="none"/>
      <path d="M242 163V156H245V163ZM240 210V201H243V210ZM239 251V237Q243 233 247 237V251Z"/>
      <path d="M260 229L275 216L292 229L308 227V251L261 256Z" fill={paper}/>
      <path d="M256 231L275 213L310 217L318 231L289 231L275 218ZM269 237H276V247H269ZM284 237H288V244H284Z"/>
      <path fill="none" d="M196 262L204 238M247 255L185 248M213 251L216 235"/>
    </g>
    <path d={cliff} fill={ink}/>
    <path d="M70 361L115 318L159 299L193 267L217 262L230 246L268 251L199 294L217 279L199 309L116 360L150 328L112 353L128 326ZM218 320L277 242L303 248L323 224L362 217L354 265L325 287L316 265L298 279L270 265L261 286L220 324Z" fill={blue}/>
    <g clip-path="url(#ink-cliff)"><path d={hatch.rock} fill={paper} opacity=".73"/>
      <path fill="url(#wood-etch)" opacity=".9" d="M360 268L338 278L307 325L277 320L240 364L170 351L188 327L121 367L132 352L74 396L110 345L237 277L346 236Z"/>
    </g>
    <path fill={paper} d="M0 366L38 340L17 364L48 354L63 339L57 360L79 347L71 361L127 338L98 360L153 345L116 367L185 342L128 378L91 373L21 414L56 379L0 399ZM0 411L88 385L50 404L111 379L80 400L143 382L122 397L172 381L222 391L180 391L120 410L129 397L49 426L65 415L0 452Z"/>
    <path fill={blue} d="M0 443L65 416L53 429L128 406L98 426L199 398L238 425L194 416L110 448L123 441L8 487L54 451L0 469ZM79 500L241 451L223 469L300 444L255 478L355 455L308 492L331 500Z"/>
    <path fill={paper} d="M0 460L73 438L51 450L143 424L112 439L191 421L152 438L58 467L81 455L0 491ZM48 500L162 458L147 470L200 459L161 478L107 492L139 475L65 500Z"/>
    <path fill={gold} d="M198 455L287 409L269 429L309 412L272 442L247 448L257 435Z"/>
  </svg>
})

export function CodeImage({code,grid}:{code:PressCode,grid:PressGrid}) {
  return <img draggable={false} alt={code.item.stem+'.svg'} class="print-code" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(pressSvg(code,grid))}/>
}

export function BookSpread({code,grid,lang,isSample}:{code:PressCode,grid:PressGrid,lang:PressLang,isSample:boolean}){
  const zh=lang==='zh',num=String(code.item.number).padStart(2,'0')
  const label=code.item.label.trim()||code.item.stem
  const width=Array.from(label).reduce((v,c)=>v+(c.charCodeAt(0)>255?1:.58),0)
  return <div class="book-wrap">
    <div class="book">
      <div class="bound left-page"><Lighthouse/></div>
      <div class="bound story-page">
        <div class="running"><span>{isSample?(zh?'听海笔记':'Soundings'):(zh?'印刷预览':'Print preview')}</span><span>{num}</span></div>
        <div class="story-title" key={code.item.stem}>
          <i/><div>{zh?'第 '+code.item.number+' 章':'Chapter '+num}</div>
          <strong style={{fontSize:width>34?'2.55cqw':width>19?'3.3cqw':width>11?'4.3cqw':undefined}} dir="auto">{label}</strong>
        </div>
        <div class="book-scan">
          <CodeImage code={code} grid={grid}/>
          <small>{isSample?(zh?'扫码听这一章':'Listen to this chapter'):(zh?'扫码访问':'Scan to open')}</small>
        </div>
        <div class="folio"><i/> {num} <i/></div>
      </div>
    </div>
  </div>
}
