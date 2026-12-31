import {render} from 'preact'
import type {ComponentChildren} from 'preact'
import {useState,useEffect,useRef} from 'preact/hooks'
import {ArrowDownToLine,CalendarPlus,Check,ChevronLeft,ChevronRight,Copy,Download,FileArchive,FolderOpen,Globe,Heart,HelpCircle,History,Link2,PenLine,Plus,Printer,Save,Ticket,Trash2,Upload,X,Undo2} from 'lucide-preact'
import {dateAt,fromCSV,minutes,monday,overnight,parseShift,toCalendar,toCSV} from './model'
import type {Person} from './model'
import {before,changes,checkSheet,hasWork,home,identifier,matchCSV,off,offline,personalLink,readLink,release,sample,sponsor} from './share'
import type {Sheet} from './share'
import {cardsZip,png,save,slot,stamp} from './export'
import {drawCard} from './cards'
import {readRotaWorkbook} from './xlsx'

const zhDefault=new URLSearchParams(location.search).get('lang')?.startsWith('zh')??navigator.language.startsWith('zh')
const copy=(zh:boolean)=>(a:string,b:string)=>zh?a:b
type T=ReturnType<typeof copy>
const days=(zh:boolean)=>zh?'周一 周二 周三 周四 周五 周六 周日'.split(' '):'Mon Tue Wed Thu Fri Sat Sun'.split(' ')
const sum=(p:Person)=>p.days.reduce((acc,d)=>acc+minutes(d),0)
function hours(m:number){return Math.floor(m/60)+'h'+(m%60?String(m%60).padStart(2,'0'):'')}
function range(week:string,zh:boolean){
  const fmt=(s:string)=>new Intl.DateTimeFormat(zh?'zh-CN':'en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'))
  const end=dateAt(week,6)
  return fmt(week)+(week.slice(0,4)!==end.slice(0,4)?' '+week.slice(0,4):'')+' – '+fmt(end)+' '+end.slice(0,4)
}
function when(s:string,t:T){
  return s?s.replace('-','–')+(overnight(s)?' +1':''):t('休','Off')
}
function Brand({t}:{t:T}){
  return <div class="brand"><span><Ticket size={26}/></span><b>QRKiln <strong>{t('排班','Rota')}</strong></b></div>
}
function Support({t}:{t:T}){
  return <details class="support"><summary><Heart size={15}/>{t('支持开源项目','Support QRKiln')}</summary>
    <p>{t('导出永久免费。若节省了你的排班时间，可在 Royalty 选择一次性 5 美元资助，另收 1 美元手续费。付款页可能默认显示 25 美元，请先核对金额。资金先进入贡献者池。','All exports are free. If this saved you time, you can choose a one-time $5 contribution plus a $1 fee. Royalty may default to $25. Check the amount first. Funds go to the contributor pool.')}</p>
    <a target="_blank" rel="noreferrer" href={sponsor}>{t('查看 Royalty 资助选项','See funding options on Royalty')} ↗</a></details>
}
const snapshot=(t:T)=>t('这是固定快照。改班后请另发新版。时刻按门店当地时间，+1 表示次日下班。导入新日历前先移除旧版，尤其是已取消的班次。','This is a snapshot. Share a new version after edits. Times are local to the shop. +1 means the next day. Remove previous events before importing an update, including cancelled shifts.')
function Phone({sheet,lang}:{sheet:Sheet,lang:boolean}){
  const [zh,toggle]=useState(lang),t=copy(zh)
  const {plan,base}=sheet,p=plan.staff[0],prev=before(base,p.id)
  useEffect(()=>{document.documentElement.lang=zh?'zh-CN':'en'},[zh])
  return <main class="phone">
    <div class="flex"><Brand t={t}/><button class="plain" onClick={()=>toggle(!zh)}><Globe/>{t('EN','中文')}</button></div>
    <section><div class="flex"><h1>{t('我的班次','My shifts')}</h1><b class="v">V{plan.revision}</b></div>
      <div class="flex period">{range(plan.week,zh)}<b>{hours(sum(p))}</b></div>
      {p.days.map((v,i)=>{
        const edit=prev&&prev[i]!==v
        return <div class={'phone-day flex'+(edit?' edit':'')} key={i}>
          <span>{days(zh)[i]} <b>{dateAt(plan.week,i).slice(-2)}</b></span>
          <span>{edit&&<small>{t('原来','Was')} {when(prev[i],t)}</small>}{when(v,t)}</span>
        </div>
      })}
      <button class="dark wide" disabled={!hasWork(p)} onClick={()=>save(toCalendar(plan,p,zh),stamp(sheet)+'.ics','text/calendar')}><CalendarPlus/>{hasWork(p)?t('下载日历文件','Save calendar file'):t('本周没有班次','No shifts this week')}</button>
      <p>{snapshot(t)}</p>
      <p>{t('请核对店长发来的版本号。此链接不含姓名，持有者均可查看。','Check this version with your manager. Anyone with the link can view the hours. It contains no staff names.')}</p>
    </section>
    <a href={home+(zh?'?lang=zh':'?lang=en')} target="_blank" rel="noreferrer">{t('免费制作自己的排班卡','Make staff cards for your team')} ↗</a>
  </main>
}
type DialogKind='help'|'add'|'rename'|'new'|'version'|'cell'|'file'|'link'|'success'|'remove'|'date'|'sample'
function Modal({t,title,onClose,children}:{t:T,title:string,onClose:()=>void,children:ComponentChildren}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=ref.current!;el.showModal();el.querySelector<HTMLElement>('input:not([type=file]),select')?.focus();return()=>el.close()},[])
  return <dialog aria-labelledby="title" ref={ref} onCancel={onClose}>
    <div class="flex"><h2 id="title">{title}</h2><button class="plain" aria-label={t('关闭','Close')} onClick={onClose}><X/></button></div>
    {children}
  </dialog>
}
function Preview({sheet,person,zh}:{sheet:Sheet,person:Person,zh:boolean}){
  const el=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    let cancelled=false
    const paint=()=>{if(!cancelled)drawCard(sheet.plan,person,before(sheet.base,person.id),zh,personalLink(sheet.plan,person,sheet.base,zh),el.current!)}
    paint();document.fonts.ready.then(paint)
    return()=>{cancelled=true}
  },[sheet,person,zh])
  return <canvas class="ticket" width="1080" height="1800" ref={el} aria-label={person.name+ (zh?'的班表':' shift card')}/>
}

function Editor(){
  const [zh,language]=useState(zhDefault),t=copy(zh)
  const [sheet,update]=useState<Sheet>(()=>sample(zh)),{plan,base}=sheet
  const [demo,setDemo]=useState(true),[history,stack]=useState<Array<{sheet:Sheet,demo:boolean}>>([])
  const [current,choose]=useState(''),[day,setDay]=useState(0)
  const [dialog,show]=useState<DialogKind|null>(null),[input,setInput]=useState('')
  const session=useRef(0),[copied,setCopied]=useState('')
  const [error,alert]=useState(''),[busy,working]=useState(false),[dirty,flag]=useState(false)
  const [mode,setMode]=useState<'start'|'compare'>('start')
  const [ready,setReady]=useState('')
  const {week,revision,staff}=plan
  const selected=staff.find(p=>p.id===current)??staff[0],ind=staff.indexOf(selected),prev=before(base,selected.id)
  const names=days(zh),link=personalLink(plan,selected,base,zh)
  const changed=staff.filter(p=>changes(p,before(base,p.id)))
  const count=staff.reduce((n,p)=>n+changes(p,before(base,p.id)),0)
  const work=staff.flatMap(p=>p.days).filter(Boolean).length
  const locked=base?.staff.some(p=>p.id===selected.id&&hasWork(p))
  useEffect(()=>{document.documentElement.lang=zh?'zh-CN':'en'},[zh])
  useEffect(()=>{
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    if(dirty)window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function open(kind:DialogKind|null,value=''){session.current++;setCopied('');alert('');setInput(value);show(kind)}
  const close=()=>open(null)
  useEffect(()=>{
    window.addEventListener('hashchange',close)
    return()=>window.removeEventListener('hashchange',close)
  },[])
  function commit(next:Sheet,isDemo=false){
    try{
      const safe=checkSheet(next)
      stack(old=>[...old.slice(-39),{sheet,demo}])
      update(safe);setDemo(isDemo);flag(!isDemo);close();return true
    }catch(e){
      alert(t('请检查姓名、日期，以及相邻的两个班次是否重叠。 ','')+(e as Error).message)
      return false
    }
  }
  function nextStaff(rows:Person[]){return commit({plan:{...plan,staff:rows},base})}
  function replace(p:Person){return nextStaff(staff.map(r=>r.id===selected.id?p:r))}
  function apply(value:string){
    try{
      const shift=parseShift(value)
      replace({...selected,days:selected.days.map((d,i)=>day===i?shift:d)})
    }catch{alert(t('请填 8-16 或 8:30-17:00，起止时刻不能相同。','Use 8-16 or 8:30-17:00 with two different times.'))}
  }
  async function read(file:File){
    const job=++session.current
    try{
      const workbook=/\.xlsx$/i.test(file.name)
      if(file.size>(workbook?1048576:100000))throw Error(t('文件过大，请使用未添加图片的原模板。','File too large. Use the original template without extra images.'))
      const bytes=new Uint8Array(await file.arrayBuffer())
      if(job!==session.current)return
      const raw=workbook?await readRotaWorkbook(bytes):new TextDecoder('utf-8',{fatal:true}).decode(bytes)
      if(job!==session.current)return
      const next=/\.json$/i.test(file.name)?checkSheet(JSON.parse(raw)):matchCSV(fromCSV(raw,week,1),sheet,mode)
      if(commit(next))choose('')
    }catch(e){
      if(job!==session.current)return
      const msg=(e as Error).message
      alert(t('请检查文件。','Check the file. ')+(msg==='Missing staff'?t('比对时请保留全部原有员工，撤班请把相应日期留空。','Keep the previous names. Clear the hours of anyone no longer scheduled.'):msg.slice(0,170)))
    }
  }
  async function output(action:'png'|'ics'|'all'|'changed'){
    const job=++session.current
    working(true)
    try{
      const prefix=stamp(sheet)+'-'+slot(sheet,selected)
      if(action==='png'){
        await document.fonts.ready
        save(await png(drawCard(plan,selected,prev,zh,link)),prefix+'.png')
      }else if(action==='ics')save(toCalendar(plan,selected,zh),prefix+'.ics','text/calendar')
      else save(await cardsZip(sheet,action==='all'?staff:changed,zh),stamp(sheet)+'-'+action+'.zip','application/zip')
      if(job!==session.current)return
      setReady(action==='all'||action==='changed'?t('编号只对本包有效。按包内 manager.txt 逐一核对，只给每人发送自己的文件。','Numbers are local to this ZIP. Check manager.txt each time and share only the intended folder.'):t('仅供本人查看。请在转发前核对班次和版本号。','Check times and version before sharing with the intended person.'))
      open('success')
    }catch{if(job===session.current){open('success');setReady('');alert(t('无法导出，请重试或使用其他浏览器。','Could not prepare the file. Try a different browser.'))}}
    finally{working(false)}
  }
  function navigate(offset:number){open('date',dateAt(week,offset))}
  const btn=(label:string,fn:()=>void,disabled=false)=><button class="dark wide" disabled={disabled} onClick={fn}>{label}</button>
  const extra=t('未保存的修改只留在当前页面，可用撤销恢复上一步。','Unsaved edits stay in this tab only. Undo restores the previous step.')

  return <div class="frame">
    <header><Brand t={t}/><nav>
      <a class="btn plain" href={offline}><ArrowDownToLine/>{t('离线版','Offline app')}</a>
      <button class="plain" onClick={()=>open('help')}><HelpCircle/>{t('指南','Guide')}</button>
      <button class="plain" onClick={()=>language(!zh)}><Globe/>{t('EN','中文')}</button>
    </nav></header>
    <main class="board">
      <section class="editor">
        <div class="eyebrow">{demo?t('咖啡店示例','Sample coffee shop'):t('门店周排班','Weekly schedule')} <span>/</span> {t('第','Version ')}{revision}{zh?' 版':''}</div>
        <h1>{t('一人一张班表','A shift card for everyone.')}</h1>
        <p class="lead">{t('点格子排班，改动一眼看清。每个人都能扫码把自己的班次存进日历。','Edit a shift, see what changed and share a personal card. One scan saves the week to a calendar.')}</p>
        <div class="files">
          <button class="dark" onClick={()=>open('new','')}><Plus/>{t('新建排班','Start blank')}</button>
          <button onClick={()=>{setMode('start');open('file')}}><FolderOpen/>{t('打开 / 导入','Open file')}</button>
          <button onClick={()=>{save(JSON.stringify(sheet,null,2),stamp(sheet)+'.json','application/json');flag(false)}}><Save/>{t('保存进度','Save work')}{dirty?' *':''}</button>
          <button onClick={()=>{const h=history.at(-1)!;stack(history.slice(0,-1));update(h.sheet);setDemo(h.demo);flag(!h.demo);choose('')}} disabled={!history.length}><Undo2/>{t('撤销','Undo')}</button>
        </div>
        <div class="paper">
          <div class="flex week">
            <div class="dates"><button class="plain" aria-label={t('上周','Previous week')} onClick={()=>navigate(-7)} disabled={week<'0100-01-08'}><ChevronLeft/></button>
              <button class="plain current" onClick={()=>navigate(0)}>{range(week,zh)}</button>
              <button class="plain" aria-label={t('下周','Next week')} onClick={()=>navigate(7)} disabled={week>'9999-12-15'}><ChevronRight/></button>
            </div>
            <button class="revision" disabled={revision>=9999} onClick={()=>open('version')}><History/>{t('新一版','New revision')}</button>
          </div>
          <div class="scroll">
            <table><thead><tr><th>{t('员工','Team')} · {staff.length}</th>
              {names.map((d,i)=><th key={d}>{d} <span>{dateAt(week,i).slice(8)}</span></th>)}
              <th>{t('时长','Total')}</th></tr></thead>
              <tbody>{staff.map(p=>{
                const prior=before(base,p.id)
                return <tr key={p.id} class={p===selected?'active':''}>
                <th scope="row"><button title={p.name} class="plain name" aria-pressed={p===selected} onClick={()=>choose(p.id)}><i/>{p.name}</button></th>
                {p.days.map((s,i)=>{
                  const diff=prior&&prior[i]!==s
                  const label=p.name+' · '+names[i]+' · '+when(s,t)+(diff?t('，原来 ',' · Was ')+when(prior[i],t):'')
                  return <td key={i}><button aria-label={label} title={label} onClick={()=>{choose(p.id);setDay(i);open('cell',s)}}
                    class={'shift '+(s?(Number(s.slice(0,2))<10?'early':Number(s.slice(0,2))<15?'mid':'late'):'empty')+(diff?' diff':'')}>
                    {s?<>{s.slice(0,5)}<br/>{s.slice(6)}{overnight(s)&&<sup>+1</sup>}</>:t('休','Off')}
                    {diff&&<i/>}
                  </button></td>
                })}
                <td class="hours">{hours(sum(p))}</td>
                </tr>
              })}</tbody>
            </table>
          </div>
          <div class="flex under"><button class="plain" disabled={staff.length>=20} onClick={()=>open('add')}><Plus/>{t('添加员工','Add person')}</button><span>{work} {t('个班次','shifts')} · {hours(staff.reduce((m,p)=>m+sum(p),0))}</span></div>
        </div>
        <div class="legend">
          <b><i/>{base?t(count+' 处变化 · '+changed.length+' 人',count+' changes · '+changed.length+' staff'):t('新排班','First version')}</b>
          <span>{t('+1 次日下班，时长未扣休息。','+1 ends next day. Breaks included.')}</span>
        </div>
        <div class="files downloads">
          <button class="dark" disabled={busy} onClick={()=>output('all')}><FileArchive/>{busy?t('处理中…','Preparing…'):t('全员卡包','All cards · ZIP')}</button>
          {base&&<button disabled={busy||!changed.length} onClick={()=>output('changed')}><Download/>{t('只发改班','Changed only')} · {changed.length}</button>}
          <button onClick={()=>window.print()}><Printer/>{t('打印','Print')}</button>
          <button onClick={()=>save(toCSV(plan),stamp(sheet)+'.csv','text/csv')}><ArrowDownToLine/>CSV</button>
        </div>
        <p class="tip">{t('文件只在本页处理。关闭前请保存进度。整张班表和压缩包含全员资料，仅限内部使用。','Files stay on this page. Save your work before leaving. Keep the full schedule and ZIP private.')}</p>
        <p class="tip">{t('分享新版后请提醒同事删除旧日历。','Remind staff to remove old calendar events after a change.')} <button class="txt" onClick={()=>open('help')}>{t('使用说明','How it works')} ↗</button></p>
      </section>
      <aside>
        <div class="switch">
          <button class="plain" aria-label={t('上一位','Previous person')} onClick={()=>choose(staff[(ind+staff.length-1)%staff.length].id)}><ChevronLeft/></button>
          <select aria-label={t('员工预览','Preview person')} value={selected.id} onChange={e=>choose(e.currentTarget.value)}>{staff.map(p=><option key={p.id} value={p.id}>{slot(sheet,p)}　{p.name}</option>)}</select>
          <button class="plain" aria-label={t('下一位','Next person')} onClick={()=>choose(staff[(ind+1)%staff.length].id)}><ChevronRight/></button>
        </div>
        <Preview sheet={sheet} person={selected} zh={zh}/>
        <div class="person">
          <button class="plain" onClick={()=>open('rename',selected.name)}><PenLine/>{t('编辑员工','Edit person')}</button>
          <button class="plain" disabled={!hasWork(selected)||busy} onClick={()=>output('ics')}><CalendarPlus/>{t('日历','Calendar')} · ICS</button>
        </div>
        <div class="share">
          <button class="dark" disabled={busy} onClick={()=>output('png')}><Download/>{t('保存图片','Save PNG')}</button>
          <button onClick={()=>open('link')}><Link2/>{t('个人链接','Link')}</button>
        </div>
      </aside>
    </main>
    <footer>
      <div class="flex foot"><div><a href={release} target="_blank" rel="noreferrer">QRKiln Rota 1.1</a>　·　MIT　·　<button class="txt" onClick={()=>open('sample')}>{t('恢复示例','Load example')}</button></div>
      <Support t={t}/></div>
    </footer>
    {dialog==='cell'&&<Modal t={t} title={selected.name+' · '+names[day]+' '+dateAt(week,day).slice(5)} onClose={close}>
      <label>{t('班次时间','Shift hours')}<input placeholder="08:30-17:00" value={input} onInput={e=>setInput(e.currentTarget.value)} onFocus={e=>e.currentTarget.select()} onKeyDown={e=>{if(e.key==='Enter')apply(input)}}/></label>
      <p>{t('可输入 8-16 或 22:30-6。结束早于开始时，按次日下班计算。一天一个班次。','Type 8-16 or 22:30-6. An earlier end means the next day. One shift per day.')}</p>
      <div class="presets">{Array.from(new Set(['',...(prev?[prev[day]]:[]),...staff.flatMap(p=>p.days),'07:00-15:00','12:00-20:00','16:00-23:00'])).slice(0,9).map(v=><button key={v} onClick={()=>apply(v)}>{when(v,t)}</button>)}</div>
      {prev&&<p>{t('上一版','Previously')} · {when(prev[day],t)}</p>}
      <strong role="alert">{error}</strong>{btn(t('确认班次','Apply shift'),()=>apply(input))}
    </Modal>}
    {(dialog==='rename'||dialog==='add'||dialog==='new')&&<Modal t={t} title={dialog==='rename'?t('编辑员工','Edit person'):dialog==='new'?t('新建空白班表','New schedule'):t('添加员工','New person')} onClose={close}>
      <label>{t('姓名或代号','Name or initials')}<input value={input} disabled={dialog==='rename'&&locked} onInput={e=>setInput(e.currentTarget.value)} maxLength={48}/></label>
      {dialog==='new'&&<p>{range(week,zh)} · {t('将替换当前班表。','Replaces the current schedule. ')}{extra}</p>}
      {dialog==='rename'&&locked?<p>{t('为保留上版记录，已有班次的员工暂不能改名或删除。取消班次请选择休息，再分享改动。','Keep the previous name for comparison. To cancel a shift, set it to Off and share the change.')}</p>:<>
      <p>{t('最多 24 个字符。姓名会显示在个人图片中。','Up to 24 characters. This name appears on the PNG.')}</p>
      <strong role="alert">{error}</strong>
      {btn(t('确认','Save'),()=>{
        if(dialog==='rename'){replace({...selected,name:input});return}
        const p={id:identifier(),name:input,days:off()}
        if(dialog==='new'?commit({base:null,plan:{week,revision:1,staff:[p]}}):nextStaff([...staff,p]))choose(p.id)
      },!input.trim())}
      {dialog==='rename'&&staff.length>1&&<button class="plain danger" onClick={()=>open('remove')}><Trash2/>{t('移除该员工','Remove from week')}</button>}
      </>}
    </Modal>}
    {dialog==='remove'&&<Modal t={t} title={t('移除员工','Remove person')} onClose={close}><p>{t('将删除此人的全部班次','This removes every shift for')} · {selected.name}</p>
      {btn(t('确认移除','Remove person'),()=>nextStaff(staff.filter(p=>p!==selected)))}</Modal>}
    {dialog==='version'&&<Modal t={t} title={t('开始改班','Start a new revision')} onClose={close}>
      <p>{t('保留当前排班为比对基准。之后的变化会标在每人的新卡上。二维码和图片不会自动更新，请重新分享。','Use this schedule as the baseline. New cards will highlight edits. Earlier cards and links stay unchanged, so send the update to the people affected.')}</p>
      {btn(t('确认并开始第 '+(revision+1)+' 版','Start version '+(revision+1)),()=>commit({base:plan,plan:{...plan,revision:revision+1}}))}
    </Modal>}
    {dialog==='date'&&<Modal t={t} title={t('复制至另一周','Copy to another week')} onClose={close}>
      <label>{t('选择该周任意一天','Choose any day that week')}<input type="date" min="1900-01-01" max="9998-12-31" value={input} onChange={e=>setInput(e.currentTarget.value)}/></label>
      <p>{t('保留员工和班次，新周从第 1 版开始。请另存原版。','Copies names and hours into version 1 of that week. Save the original separately.')}</p>
      <strong role="alert">{error}</strong>
      {btn(t('使用这一周','Use this week'),()=>{
        try{
          const d=new Date(input+'T12:00:00')
          const next=monday(d)
          if(next===week)close()
          else commit({base:null,plan:{...plan,week:next,revision:1}})
        }catch{alert(t('请选择有效日期','Choose a valid date'))}
      },!input)}
    </Modal>}

    {dialog==='file'&&<Modal t={t} title={t('打开班表','Open a schedule')} onClose={close}>
      <p>{t('先核对下方日期。Excel 仅读码窑模板首张表的姓名和班次。UTF-8 CSV 请使用下列标题行。打开保存的 JSON 可恢复日期和版本。','Check the week below. Excel import reads names and shifts from the first sheet of the QRKiln template. UTF-8 CSV uses the header below. Saved JSON restores dates and history.')}</p>
      <code>name,Mon,Tue,Wed,Thu,Fri,Sat,Sun</code>
      <a class="btn plain" href={'https://qrkiln.deed.page/weekly-staff-schedule'+(zh?'-zh':'')+'.html'} target="_blank" rel="noreferrer"><ArrowDownToLine/>{t('获取 Excel 模板','Get the Excel template')} ↗</a>
      <button class="plain" onClick={()=>save(toCSV(sample(zh,week).plan),'sample.csv','text/csv')}><Download/>{t('下载示例 CSV','Get sample CSV')}</button>
      <label>{t('Excel / CSV 导入方式','Excel / CSV for ')} · {range(week,zh)}
        <select value={mode} onChange={e=>setMode(e.currentTarget.value==='start'?'start':'compare')}>
          <option value="start">{t('替换为第 1 版','Replace as version 1')}</option>
          <option value="compare">{t('按姓名与本版比对','Compare by name with current version')}</option>
        </select>
      </label>
      <p>{t('文件将替换当前排班。','Files replace the current schedule. ')}{extra}</p>
      <label class="btn dark upload"><Upload/>{t('选择 XLSX、CSV 或 JSON','Choose XLSX, CSV or JSON')}<input type="file" accept=".xlsx,.csv,.json" onChange={e=>{const el=e.currentTarget,f=el.files?.[0];el.value='';if(f)read(f)}}/></label>
      <strong role="alert">{error}</strong>
    </Modal>}
    {dialog==='sample'&&<Modal t={t} title={t('恢复示例','Load example')} onClose={close}>
      <p>{t('这会替换当前班表，关闭前可撤销。','This replaces your current schedule. You can undo it before leaving this page.')}</p>
      {btn(t('恢复示例','Load example'),()=>commit(sample(zh),true))}
    </Modal>}
    {dialog==='link'&&<Modal t={t} title={selected.name+' · V'+revision} onClose={close}>
      <p>{t('任何拿到链接的人都能查看此人的本周时间和修改前时间。链接不含姓名，不会自动更新。扫码或点击将打开 GitHub Pages。','Anyone with the link can see this week’s hours and previous times for this person. No name is included. The snapshot opens on GitHub Pages and does not update.')}</p>
      <input aria-label={t('个人链接','Personal link')} readOnly value={link} onFocus={e=>e.currentTarget.select()}/>
      <button class="dark wide" onClick={async()=>{
        const job=++session.current
        try{await navigator.clipboard.writeText(link);if(job===session.current)setCopied(link)}
        catch{if(job===session.current)alert(t('请选中上方链接并手动复制。','Select and copy the link above.'))}
      }}>{copied===link?<Check/>:<Copy/>}{copied===link?t('已复制','Copied'):t('复制个人链接','Copy personal link')}</button>
      <strong role="alert">{error}</strong>
      <a href={link} target="_blank" rel="noreferrer">{t('查看个人版','View staff page')} ↗</a>
    </Modal>}
    {dialog==='success'&&<Modal t={t} title={ready?t('已准备下载','Download ready'):t('导出提示','Export')} onClose={close}>
      <strong role="alert">{error}</strong>
      {ready&&<><p>{ready}</p><p>{snapshot(t)}</p>
      <div class="thank"><b>{t('这次省下了时间？','Saved time on this week’s rota?')}</b>
        <p>{t('可以一次性支持 5 美元，另收 1 美元手续费。请在 Royalty 手动选 5 美元，默认可能是 25 美元。款项进入开源贡献者池。使用和导出始终免费。','A one-time $5 gift plus a $1 fee supports the contributor pool. Select $5 on Royalty, which may default to $25. All exports stay free.')}</p>
        <a href={sponsor} target="_blank" rel="noreferrer"><Heart size={15}/> {t('查看支持选项','Fund QRKiln on Royalty')} ↗</a></div></>}
      {btn(t('返回班表','Back to schedule'),close)}
    </Modal>}
    {dialog==='help'&&<Modal t={t} title={t('一周怎么排','Planning a week')} onClose={close}>
      <ol>
        <li>{t('先点日期选择一周，点新建或导入。最多 20 人，每人每天一个班次。通过姓名预览卡片。','Pick the week, then start blank or import an Excel template or CSV. Up to 20 people, one shift per day. Select a name to preview a card.')}</li>
        <li>{t('点击时间格可填 9-17 或 18-1，休息日留空。仅核对一周内的重叠，周日跨夜请与下一周另核。显示钟面时长，不扣休息，不校正夏令时。','Select a cell. Try 9-17 or 18-1. Leave days off blank. Check overnight shifts at week boundaries separately. Totals use clock time without breaks deducted or daylight-saving adjustments.')}</li>
        <li>{t('保存 JSON，另存个人图片或打包下载。改班前点新一版，以当前时间表作对照。要取消班次，请将时间格改为休。','Save the JSON and download the cards. Before editing a posted week, start a revision. Set a cancelled shift to Off.')}</li>
        <li>{snapshot(t)}</li>
      </ol>
      <p>{t('图片带员工姓名。二维码和链接不含姓名，但任何持有者都能打开这一行的时间和改动。仅发给本人。本工具不自动发信、不跟踪阅读。','Images show names. Anyone with a QR or link can read that row’s hours and changes without names. Share each card privately. No messaging or read receipts.')}</p>
      <p>{t('关闭页面不保留文件。私密数据推荐使用离线版。扫码需联网打开 GitHub Pages。','No automatic storage. Use the offline file for private data. Scanning a QR needs access to GitHub Pages.')}</p>
      <a href={offline}>{t('下载离线版','Download offline HTML')} ↗</a>
    </Modal>}
  </div>
}
const root=document.querySelector('#app')!
const manager=document.createElement('div'),viewer=document.createElement('div')
root.replaceChildren()
let editorLang=''
function route(){
  if(!location.hash){
    root.replaceChildren(manager)
    if(!manager.hasChildNodes())render(<Editor/>,manager)
    else if(editorLang)document.documentElement.lang=editorLang
    render(null,viewer)
    return
  }
  if(manager.isConnected)editorLang=document.documentElement.lang
  root.replaceChildren(viewer)
  try{
    const s=readLink(location.hash)
    render(<Phone sheet={s} lang={s.zh} key={location.hash}/>,viewer)
  }catch{
    render(<main class="phone"><h1>Incomplete link</h1><p>Check the complete link with your manager. 班表链接不完整，请确认后重试。</p><a href={home}>QRKiln Rota</a></main>,viewer)
  }
}
route()
window.addEventListener('hashchange',route)
