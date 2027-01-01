// Static bilingual handoff pages. No roster inputs, tracking scripts or user data.
import {mkdirSync,readFileSync as read,writeFileSync as write} from 'node:fs'
import {join} from 'node:path'
const dir='release/rota-site'
mkdirSync(dir,{recursive:true})
const root='https://qrkiln.deed.page/'
const release='https://github.com/wkg1/qrkiln/releases/download/rota-v1.1.0/'
const home='https://wkg1.github.io/qrkiln/rota.html'
const icon=read('src/rota/mark.svg','utf8')
const name='weekly-staff-schedule'
const english=name+'.html',chinese=name+'-zh.html'
const template=read('tools/rota-page.html','utf8')
write(join(dir,'rota-page.css'),read('tools/rota-page.css'))
write(join(dir,'rota-mark.svg'),icon)
write(join(dir,'rota-card-share.png'),read('examples/rota/rota-share.png'))
for (const locale of ['zh','en']){
  const zh=locale==='zh'
  const t=(zhText,enText)=>zh?zhText:enText
  const output=zh?chinese:english
  const fields={
    locale,lang:t('zh-CN','en'),title:t('每周员工排班表 Excel 模板免费下载 · 夜班、调班与个人日历 | 码窑排班','Free weekly staff schedule template for Excel · Shift changes and calendars | QRKiln Rota'),
    description:t('给咖啡店和小店的中英文周排班表，适合 1 至 20 人。下载 Excel 模板，核对跨夜工时，把改过的班次分别发给受影响的店员。无需注册。','Download a free Excel rota for 1–20 employees. Print weekly hours, include overnight shifts and export an updated shift card and calendar for each person who changed.'),
    root,canonical:root+output,english:root+english,chinese:root+chinese,other:t(english,chinese),otherName:t('English','简体中文'),
    studio:t('印前工具','Print tools'),studioURL:t('zh.html','index.html'),brand:t('排班','Rota'),
    xlsx:'weekly-staff-schedule-'+locale+'.xlsx',
    mirror:release+'QRKiln-Rota-Weekly-'+locale.toUpperCase()+'.xlsx',
    mirrorText:t('GitHub 备用下载','Mirror on GitHub'),
    app:home+'?lang='+locale,offline:release+'QRKiln-Rota-1.1.0-cafe.zip',
    tag:t('小店周排班　 /　1–20 人','WEEKLY STAFF SCHEDULE　 /　1–20 PEOPLE'),
    headline:t('改了三班，','Three shifts changed.'),
    end:t('只发给两个人。','Tell just two people.'),
    lead:t('在 Excel 里排好一周，打印全店班表。临时换班时，码窑会标出变动，只导出受影响员工的个人班次卡和日历。','Plan the week in Excel and print a copy for the shop. When shifts change, Rota highlights the edits and makes new cards and calendars for just the people affected.'),
    download:t('下载门店周排班表（Excel）','Download Excel template'),try:t('试用排班工具','Try the planner'),
    note:t('免费 · 无需注册 · 无宏 XLSX · 含五人咖啡店样例','Free XLSX · No macros or sign-up · Five example employees'),
    image:'rota-'+locale+'-card.png',
    alt:t('阿岚新版班次卡。周四和周六有改动，周工时 38 小时。','Mira’s revised card with Thursday and Saturday highlighted. Five shifts, 38 hours.'),
    caption:t('查看原尺寸示例卡','View the full-size example'),person:t('阿岚','Mira'),second:t('小林','Theo'),thu:t('周四','Thu'),sat:t('周六','Sat'),off:t('休息','Off'),
    kicker:t('咖啡店样例　/　1 月 4–10 日','CAFÉ EXAMPLE　/　JAN 4–10'),
    example:t('周四晚点来，周六来帮忙。','A later start and an extra Saturday.'),
    explain:t('阿岚周四推迟两小时上班，周六多上一班。小林接手打烊，次日凌晨 1 点下班。其他三人的班次不变。','Mira starts two hours later on Thursday and picks up a Saturday shift. Theo stays to close at 1 am. The other three schedules stay the same.'),
    who:t('员工','Staff'),day:t('日期','Day'),first:t('第 1 版','Version 1'),next:t('第 2 版','Version 2'),
    demo:t('用两张表试一次','Try both versions'),getFirst:t('首版 CSV','First CSV'),getNext:t('改班 CSV','Revised CSV'),
    use:t('从周表到个人日历','From worksheet to calendar'),
    step1:t('填写周表','Fill the sheet'),text1:t('在「排班」页把示例换成姓名或代号。每天一班，按 07:00-15:00 填写，休息留空。18:00-01:00 表示次日下班。在「周览」打印全表。','Replace the names on Schedule with initials. Use one shift per day, like 07:00-15:00. Leave days off blank. A shift of 18:00-01:00 ends the next morning. Print the Week tab.'),
    step2:t('比对改班','Compare the weeks'),text2:t('在排班工具中选好周次，点「打开 / 导入」载入原表。改好后另存一份，保留原姓名，选择「按姓名与本版比对」再打开。也可依次导入上面的两份 CSV。','Select the week in Rota and open the first file. Save a revised copy with the same names. Choose Open file and Compare by name to import the revision. For a quick test, use the two CSVs above.'),
    step3:t('发给本人','Share one card'),text3:t('选「只发改班」。用压缩包里的 manager.txt 核对收件人，只发给本人对应的图和 ICS。日历不会自动更新，改班后提醒对方先移除旧事件。','Choose Changed only. Match each numbered folder to the name in manager.txt. Send only that person’s PNG and ICS. Ask them to remove old events before importing again.'),
    downloadAll:t('下载完整离线包','Download the offline kit'),kit:t('含中英文模板、独立工具和两版样表。解压后打开 rota.html。','Includes both Excel templates, the planner and two sample schedules. Extract the ZIP and open rota.html.'),
    safety:t('使用前请留意','Before sharing'),limits:t('只读取码窑模板首张表的姓名和班次。周次以排班工具中的日期为准。时长包含休息，按当地钟面时间计算，另查跨周衔接。真实资料建议在离线版处理。','Rota reads names and shifts on the first tab of its own template. Check the dates in the planner. Totals use local clock hours including breaks. Check shifts crossing into another week yourself. Use the offline kit for real schedules.'),
    privacy:t('卡片上有姓名。持有个人链接的人都能读取该行班次。扫码需联网打开 GitHub Pages。请勿转发整份压缩包。','Cards show names. Anyone with a personal link can read that row of shifts. Scanning opens GitHub Pages online. Keep the full ZIP private.'),
    ledgerLabel:t('独立付费工具　/　SHIFT LEDGER','OPTIONAL PAID TOOL　/　SHIFT LEDGER'),
    ledgerTitle:t('同样七小时，谁替了夜班？','Seven hours either way. Who covered the shift?'),
    ledgerExample:t('打烊班换了人，上下班都晚了五分钟。Shift Ledger 在本机比对计划和打卡记录，逐班列出替班、时间变化和缺失记录。','Both punches moved five minutes and a different person closed. Shift Ledger checks the schedule against clock records offline and flags cover, time changes and missing shifts.'),
    ledgerOrder:t('Toku 商用许可 · 一次性 1 美元','Licence on Toku · $1 once'),
    ledgerRow:t('夜班','Night shift'),ledgerCode:t('工号','Staff ID'),ledgerTime:t('起止','Hours'),ledgerMinutes:t('分钟','Min'),
    ledgerPlan:t('计划','Plan'),ledgerActual:t('打卡','Clock'),
    ledgerResult:t('替班 · 上下班均晚 5 分钟','Cover · Both punches 5 min later'),
    ledgerFormat:t('下单前核对文件格式','Check the file format before ordering'),
    ledgerInputs:t('需要 Python 3.9+ 和两份专用 CSV。请把周表整理成每班一行，两表使用同一个班次编号。打卡记录须配对，起止时间均写明年月日和时分。','Use Python 3.9+ and two CSVs with the header below. Reshape the weekly grid to one row per shift. Match IDs across files and pair each clock-in with a clock-out. Use YYYY-MM-DD HH:MM for both.'),
    ledgerDelivery:t('下单只填 SHIFT LEDGER。接单后一天内通过 Toku 交付英文脚本、示例和预期报告，供一家企业内部使用。员工数据留在本机。','Enter SHIFT LEDGER as the request. Within a day of acceptance, get the script, examples and expected report via Toku for one business to use internally. Keep staff records local.'),
    help:t('这周少发了几张截图？','Did this save you a round of screenshots?'),
    fund:t('模板与工具始终免费。如愿支持维护，可在 Royalty 选一次性 5 美元，平台另收 1 美元，合计 6 美元。默认可能是 25 美元，请核对。款项进入开源贡献者池。','The template and app are free. To help maintain them, you can choose a one-time $5 contribution on Royalty. A $1 fee brings it to $6. Check the amount as it may default to $25. Contributions go to the project’s contributor pool.'),
    support:t('查看自愿资助选项','See funding options'),source:t('查看源码','Source'),host:t('托管与访问统计','Hosting and analytics')
  }
  write(join(dir,fields.xlsx),read('examples/rota/QRKiln-Rota-Weekly-'+locale.toUpperCase()+'.xlsx'))
  for(const v of ['first.csv','second.csv','card.png']) write(join(dir,'rota-'+locale+'-'+v),read('examples/rota/'+locale+'-'+v))
  const html=template.replace(/{{(\w+)}}/g,(_all,key)=>{
    if(!Object.hasOwn(fields,key))throw Error('Unknown template key '+key)
    return fields[key]
  })
  if(html.includes('{{')) throw Error('Unfilled template')
  write(join(dir,output),html)
}
