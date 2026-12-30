import {createContext} from 'preact'
import {useContext} from 'preact/hooks'
import {BatchError} from './batch'
import {PlanError} from './plan'
export type Language='en'|'zh'
export type Copy=(zh:string,en:string)=>string
export const Locale=createContext<Language>('en')
export function useCopy():Copy {
  const language=useContext(Locale)
  return (zh,en)=>language==='zh'?zh:en
}
export const repo='https://github.com/wkg1/qrkiln'
export const funding='https://app.royalty.dev/wkg1/qrkiln'
export const appUrl='https://wkg1.github.io/qrkiln/'
export const mm=(v:number)=>String(+v.toFixed(2))

export function explain(e:unknown,t:Copy):string {
  const messages={
    payload:t('请输入要写入二维码的内容。','Enter something to encode.'),
    long:t('内容过长，请缩短到 512 个 UTF-8 字节以内。','Shorten the content to 512 UTF-8 bytes or less.'),
    label:t('牌面文字限一行，最多 32 个字符。','Use one line of up to 32 characters for the caption.'),
    shape:t('请选择牌型。','Choose a shape.'),
    font:t('文字未能转为轮廓。请检查字符，或清空文字后重试。','Unable to outline this caption. Try different characters or leave it blank.'),
    settings:t('请检查尺寸和打印参数。','Check the dimensions and print settings.'),
    link:t('请填写完整的 http:// 或 https:// 链接。','Enter a complete http:// or https:// URL.'),
    network:t('请输入 Wi-Fi 名称。','Enter the Wi-Fi network name.'),
    password:t('请填写密码或选择开放网络。','Enter the password or choose an open network.'),
    empty:t('粘贴列表或导入 CSV 文件后即可预览。','Paste a list or import a CSV to preview it.'),
    tooMany:t('每批最多 100 件，请拆分后再导入。','Split the list into batches of up to 100 tags.'),
    csv:t('双引号有误。字段中的双引号请写成两个双引号。','Check the CSV quotes. Escape a double quote by doubling it.'),
    columns:t('每行须有相同的列数，最多两列。含逗号的内容要加双引号。','Use the same one or two columns for each row. Quote values that contain commas.'),
    header:t('请使用「链接,标签」或「url,label」作为表头。','Use url,label or label,url as the header.'),
    missingPayload:t('二维码内容不可为空。','QR content is missing.'),
    placeholder:t('请在内容模板里写入 {n} 作为序号位置。','Add {n} to your content pattern for the serial number.'),
    numbers:t('起点须为非负整数，数量 1–100，位数 0–16。','Use a nonnegative start, 1–100 tags and 0–16 digits.'),
    bed:t('请检查平台大小、间距和边距。','Check the bed size, gap and margins.'),
    tooLarge:t('成品放不下，请减小宽度或选更大的平台。','Reduce the tag width or choose a larger sheet.'),
  }
  if(e instanceof BatchError)return (e.row?t('第 '+e.row+' 行 · ','Row '+e.row+' · '):'')+messages[e.code]
  if(e instanceof PlanError)return messages[e.code]
  if(e instanceof RangeError&&e.message==='price')return t('请填写有效单价及运费，最多两位小数。','Enter valid prices with up to two decimal places.')
  if(e instanceof RangeError&&['shop','reference'].includes(e.message))return t('请检查店名或订单编号。','Check the shop name and reference.')
  if(e instanceof RangeError)return t('文件过大，请缩小批量后重试。','This export is too large. Try a smaller batch.')
  return t('无法生成文件，请缩短内容或更换文字后重试。','Could not build the file. Try shorter content or another caption.')
}
