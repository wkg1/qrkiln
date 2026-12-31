import type {T} from './proofCopy'
import type {Finding,Side} from './revisionReview'
import type {Change,SheetSize,Spot} from './revisionTypes'

export function sideName(s:Side,t:T){
  return s==='before'?t('签样','Approved'):t('修订稿','Revision')
}
export function changeName(status:Change,t:T){
  return {
    same:t('相符','Match'),
    changed:t('内容变了','Changed'),
    moved:t('移位','Moved'),
    missing:t('未读到','Missing'),
    added:t('新增','Added'),
    unsupported:t('无法比对','Unsupported')
  }[status]
}
export function pageLabel(page:number,t:T){
  return t('第 '+page+' 页','p. '+page)
}
export const millimeters=(x:number)=>x.toFixed(1).replace(/\.0$/,'')
export const coordinate=(s:Spot)=>millimeters(s.x)+' × '+millimeters(s.y)+' mm'
export function paperLabel(size:SheetSize|null,t:T){
  return size?millimeters(size.width)+' × '+millimeters(size.height)+' mm':t('无此页','Absent')
}
export function itemName(item:Finding,t:T){
  if(item.kind==='limit')return t('受限','Capped')
  if(item.kind==='sheet'){
    if(!item.sheet.before)return t('增加一页','Page added')
    if(!item.sheet.after)return t('减少一页','Page lost')
    return t('尺寸变化','Resized')
  }
  return changeName(item.row.status,t)
}
export function describeFinding(item:Finding,t:T){
  if(item.kind==='limit'){
    const targets=item.before&&item.after?t('两份稿件','Both PDFs'):sideName(item.before?'before':'after',t)
    return t(targets+'的渲染尺寸受限，请放大复查小码。',targets+' · Rendering was capped. Inspect small symbols manually.')
  }
  if(item.kind==='sheet'){
    const {before,after}=item.sheet
    return t('请检查页序、出血和页面裁切设置。','Check the page order, bleed and crop settings.')+' '+paperLabel(before,t)+' → '+paperLabel(after,t)
  }
  const {status,before,after}=item.row
  if(status==='moved'&&before&&after){
    if(before.page!==after.page)return t('相同的码出现在了另一页，请确认页序。','The same data was read on a different page. Check the page order.')
    const dist=Math.hypot(before.x-after.x,before.y-after.y).toFixed(2).replace(/\.?0+$/,'')
    return t('内容一致，中心移了约 '+dist+' mm，超出容差。','Same contents, about '+dist+' mm apart. This exceeds the tolerance.')
  }
  return {
    same:t('同一页上读出相同内容，码中心在容差内。','Same data and page. The centers are within tolerance.'),
    changed:t('这个位置的内容变了。请核对对应商品或章节。','Different data at this position. Check the item or chapter.'),
    moved:t('中心位置超出容差。','The shift exceeds the tolerance.'),
    missing:t('修订稿未读到这个码。请检查是否漏放或难以识别。','No corresponding read in the revision. Check for missing or illegible artwork.'),
    added:t('签样未读到这个码。确认是否为新增内容。','No corresponding read in the approved file. Confirm the addition.'),
    unsupported:t('不支持的码或分段内容，请用独立读码器复核。','Unsupported or multipart content. Check it with a separate reader.')
  }[status]
}
