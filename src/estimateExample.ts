import {blankWork,type Rates} from './pricing'
import {newOrder,acceptEstimate,type Order} from './order'
import type {Language} from './locale'

// This is a separate, disposable workshop exercise. Quantities are from
// the 0° test slice in docs/slicer-test.md. All rates are illustrative.
export function exampleEstimate(lang:Language):Order{
  const zh=lang==='zh'
  const rates:Rates={
    currency:zh?'CNY':'USD',machine:zh?'3':'1.50',labor:zh?'45':'24',fee:'5',target:'30',
    materials:{0:{kg:zh?'79':'18',density:'1.24'},1:{kg:zh?'98':'22',density:'1.24'}}
  }
  const order=newOrder(rates.currency)
  order.proof={...order.proof,reference:'DEMO-012',shop:zh?'码窑示例工坊 · 模拟报价':'QRKiln Studio · Sample quote'}
  order.run={bed:220,sizes:[12],plates:{0:{seconds:32191,count:12,slots:[
    {index:0,g100:0,cm100:5926},{index:1,g100:0,cm100:468}
  ]}}}
  const work={...blankWork(true),laborMinutes:'15',extras:zh?'5':'2'}
  return acceptEstimate(order,12,work,rates,zh?'8':'6')
}
