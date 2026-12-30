/** Create a public sample for HTML viewers that evaluate every script tag.
 * Keep the production module byte-for-byte. Put legal text in a hidden pre,
 * omit crawler metadata and make the third-party host boundary visible. */
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
const {version}=JSON.parse(readFileSync('package.json','utf8'))
const html=readFileSync('release/QRKiln-'+version+'-offline.html','utf8')
const stylesheet=`
.host-note{font-size:13px;line-height:1.4;font-weight:650;text-align:center;color:#fff;background:#292b28;padding:7px 10px 8px}
.host-note a{color:#ffda67;text-decoration:underline;text-underline-offset:3px;margin-inline-start:13px;white-space:nowrap}
.host-note a:focus-visible{outline-color:#ffda67}
html:lang(zh) .demo-en,html:not(:lang(zh)) .demo-zh,.export-bar .local{display:none}
@media(min-width:921px){.work{height:calc(100dvh - var(--header) - 34px);min-height:612px}}
@media(max-width:540px){.host-note{font-size:12px}.host-note a{margin-inline-start:7px}}
`
const link='<a href="https://github.com/wkg1/qrkiln/releases/latest" target="_blank" rel="noopener noreferrer">'
const notice=`<aside class="host-note" role="note">
  <span class="demo-en">Third-party preview · Use sample data only${link}Download offline ↗</a></span>
  <span class="demo-zh">第三方预览 · 仅用示例数据${link}下载离线版 ↗</a></span>
</aside>`
const demo=html
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,'<meta name="robots" content="noindex">')
  .replace(/<script type="text\/plain" id="license-notices">([\s\S]*?)<\/script>/,(_,data)=>
    '<pre hidden id="license-notices">'+data.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre>')
  .replace('</style>',()=>stylesheet+'</style>')
  .replace('<body>',()=>'<body>\n'+notice)
const moduleCode=/<script type="module">([\s\S]*?)<\/script>/
assert.equal(demo.match(/<script\b/ig)?.length,1)
assert.ok(demo.includes(notice)&&demo.includes(stylesheet)&&demo.includes('SIL OPEN FONT LICENSE'))
assert.ok(moduleCode.test(demo))
assert.equal(demo.match(moduleCode)[1],html.match(moduleCode)[1])
writeFileSync('dist/demo.html',demo)
