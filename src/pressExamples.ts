import {csvTable} from './pressInput'
import type {PressLang} from './pressTypes'

const recordings=[
  ['潮线','The tide line'],['黎明前的港口','Harbour before dawn'],['第一班渡船','First ferry'],['白塔','The white tower'],['海盐','Sea salt'],
  ['沿着礁石','Along the reef'],['微风转向','The wind shifts'],['石滩','Pebble beach'],['浅水洼','Tide pools'],['海堤尽头','End of the seawall'],
  ['船坞','The dry dock'],['晨市','Morning market'],['桥下的回声','Under the bridge'],['候鸟','Birds of passage'],['晒网','Drying the nets'],
  ['浮标','The buoy'],['灯船','The lightship'],['近岸水流','Nearshore currents'],['航线','Shipping lanes'],['河口','Estuary'],
  ['背风面','To leeward'],['沙丘','The dunes'],['退潮之后','After low water'],['遥远的雾笛','Distant foghorns'],['木栈道','Timber walkway'],
  ['沙洲','Sandbank'],['蓝色小屋','The blue cottage'],['潮汐表','Tide tables'],['南风','A southerly wind'],['午后的航标','Afternoon beacons'],
  ['码头边','On the quay'],['岸上的绳索','Coils of rope'],['浪尖','Whitecaps'],['帆影','A sail on the horizon'],['锚地','At anchor'],
  ['海鸟栖息地','A nesting ground'],['探出水面','Surfacing'],['河床','Riverbed'],['修船人','The boat builder'],['沉船','The wreck'],
  ['雨落甲板','Rain on the deck'],['阵风','Squall'],['避风港','Shelter'],['雾中来信','Letters from the fog'],['无人岛','Uninhabited'],
  ['群岛之间','Island channels'],['回旋的海鸥','Gulls circling'],['石阶','Stone steps'],['黑沙湾','Black sand bay'],['入夜之前','Before dark'],
  ['海平线','The horizon'],['归港','Coming home'],['水下录音','Underwater sounds'],['守夜人','Night watch'],['潮声不息','Restless water'],
  ['灯塔的光','Lighthouse beams'],['夜航','Night passage'],['星图','Star chart'],['大雾散去','Lifting fog'],['下一次涨潮','The next high tide']
]

export function bookCsv(lang:PressLang,count=60) {
  return csvTable([['url','label'],...recordings.slice(0,count).map((pair,i)=>[
    'https://example.org/audio/'+String(i+1).padStart(3,'0'),pair[lang==='zh'?0:1]!
  ])])
}
