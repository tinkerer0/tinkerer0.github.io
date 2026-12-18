import {ZONES} from './sim.js';
// Ordered by price. `reach` widens the ram, `fever`/`charge` lengthen and hasten the
// fever, `armor` is the share of truck and patrol damage shrugged off, `bonus` adds
// to the parts earned (%), `refuel` adds oil per fuel truck, `thrift` is the share of
// oil drain saved (negative burns more). `pace` adds to road speed, `grip` is the share of
// the crash slowdown shrugged off, `patrolRam` lets the car ram patrol cars.
const car=spec=>Object.freeze({chain:3,model:'compact',...spec});
export const VEHICLES = Object.freeze([
  car({id:'starter',name:'통통이',tagline:'균형형',oil:100,hull:100,cost:0,color:0xee713c}),
  car({id:'ranger',name:'쌩쌩이',tagline:'오일형',trait:'오일을 많이 싣는다 · 내구도가 약하다',oil:120,hull:80,cost:200,color:0x54a6b5}),
  car({id:'bulldog',name:'덩치',tagline:'내구형',trait:'튼튼하다 · 받은 차가 세게 날아간다',oil:100,hull:150,chain:4,cost:350,color:0xe7b94f,model:'van'}),
  car({id:'taxi',name:'노랑이',tagline:'수집형',trait:'부품을 더 많이 얻는다',oil:100,hull:100,cost:500,color:0xf2c230,bonus:30}),
  car({id:'dozer',name:'넙죽이',tagline:'삽날형',trait:'차선 사이에 서면 두 차선을 함께 받는다',oil:100,hull:110,cost:700,color:0xd99a2b,reach:.7}),
  car({id:'drum',name:'기름통',tagline:'주유형',trait:'주유차가 자주 나온다 · 오일 탱크가 작다',oil:82,hull:90,cost:900,color:0x5fb04a,model:'fuel',fuelLuck:.11}),
  car({id:'siren',name:'삐뽀',tagline:'단속형',trait:'순찰차가 자주 나온다 · 받으면 앞장서 길을 쓸고 부스터 계기가 크게 찬다',oil:80,hull:100,cost:1100,color:0xf4f1e6,model:'patrol',patrolRam:true,patrolLuck:.05,patrolCharge:15}),
  car({id:'rocket',name:'불꽃이',tagline:'부스터형',trait:'부스터가 폭발로 시작하고 더 오래 간다',oil:100,hull:85,cost:1300,color:0xd9534a,fever:1,feverBlast:11}),
  car({id:'minibus',name:'꼬마버스',tagline:'연쇄형',trait:'받은 차가 버스처럼 차선을 밀고 나간다',oil:100,hull:130,chain:3,bowlRam:.8,cost:1600,color:0x3f6fb5,model:'bus'}),
  car({id:'monster',name:'왕발이',tagline:'장갑형',trait:'받으면 옆 차선 차까지 튕겨 나간다 · 트럭·순찰차에 덜 다친다',oil:100,hull:140,cost:2200,color:0x3b4650,armor:.5,grip:.6,stomp:3.4}),
  car({id:'hauler',name:'짐꾼',tagline:'철벽형',trait:'느리다 · 트럭·순찰차를 밀어 부순다',oil:100,hull:180,cost:2800,color:0x566573,model:'truck',armor:.8,grip:1,pace:-.05,truckRam:true}),
  car({id:'racer',name:'번개',tagline:'속도형',trait:'아주 빠르다 · 오일을 많이 먹고 내구도가 약하다',oil:100,hull:50,cost:3500,color:0x7d5bd6,pace:.25,thrift:-.28}),
]);

// The in-game help. Add a row here when a new kind of traffic or rule is added;
// a row with `type` is drawn with that car's picture (assets/ui/traffic-<type>.png).
// What each road car is called on screen.
export const NAMES = Object.freeze({compact:'소형차',van:'밴',truck:'트럭',tanker:'유조차',bus:'버스',patrol:'순찰차',fuel:'주유차',racer:'스포츠카',carrier:'카캐리어',mixer:'레미콘',tow:'견인차',ambulance:'구급차',cash:'현금 수송차',barrier:'공사 가림막'});
export const GUIDE = Object.freeze([
  Object.freeze({title:'규칙 하나',tone:'key',rows:Object.freeze([
    {name:'⚠ 없는 차',text:'받는다'},
    {name:'⚠ 붙은 차',text:'피한다 · 부스터 중엔 부순다'},
  ])}),
  Object.freeze({title:'기본',tone:'rules',rows:Object.freeze([
    {name:'조작',text:'좌우로 끌어서 앞차를 받는다'},
    {name:'오일',text:'계속 준다 · 0이면 끝'},
    {name:'내구도',text:'⚠ 차에 박으면 준다 · 0이면 끝'},
    {name:'부스터',text:'차를 부수면 찬다 · 켜지면 전부 부순다'},
    {name:'단계',text:'부스터가 끝나면 다음 단계 · 강화 하나 고르기'},
    {name:'부품',text:'부순 만큼 모인다 · 차고에서 쓴다'},
  ])}),
  Object.freeze({title:'받으면 좋은 차',tone:'good',rows:Object.freeze([
    {type:'fuel',name:'주유차',text:'오일 +'},
    {type:'ambulance',name:'구급차',text:'내구도 +'},
    {type:'cash',name:'현금 수송차',text:'부품 +'},
    {type:'bus',name:'버스',text:'차선을 쓸어 낸다'},
    {type:'tanker',name:'유조차',text:'터져서 주변을 날린다'},
    {type:'racer',name:'스포츠카',text:'세 차선을 튕겨 다닌다'},
    {type:'carrier',name:'카캐리어',text:'싣던 차를 쏟는다'},
    {type:'mixer',name:'레미콘',text:'통이 굴러간다'},
    {type:'tow',name:'견인차',text:'빙빙 돌며 쓸어 낸다'},
    {type:'compact',name:'소형차 · 밴',text:'날아가 다른 차를 부순다'},
  ])}),
  Object.freeze({title:'⚠ 피할 차',tone:'bad',rows:Object.freeze([
    {type:'truck',name:'트럭',text:'내구도가 크게 준다'},
    {type:'patrol',name:'순찰차',text:'내구도가 준다 · 좌우로 오간다'},
    {type:'barrier',name:'공사 가림막',text:'내구도가 준다 · 차선을 막는다'},
  ])}),
  Object.freeze({title:'구간 · 시내에서 출발, 단계마다 바뀐다',tone:'rules',rows:Object.freeze([...ZONES.map(z=>({name:z.name,text:z.stars.map(t=>NAMES[t]).join(' · ')})),
  ])}),
]);

// First-run cues, one per car the opening script introduces (sim.js TUTORIAL).
export const LESSONS = Object.freeze({
  compact:{name:'소형차',text:'들이받기',tone:'good'},
  truck:{name:'트럭',text:'박으면 내구도가 준다',tone:'bad'},
  fuel:{name:'주유차',text:'받으면 오일이 찬다',tone:'good'},
  bus:{name:'버스',text:'받으면 앞차를 쓸어 낸다',tone:'good'},
  tanker:{name:'유조차',text:'받으면 폭발',tone:'good'},
  racer:{name:'스포츠카',text:'받으면 좌우로 튕긴다',tone:'good'},
  patrol:{name:'순찰차',text:'박으면 내구도가 준다',tone:'bad'},
  // Shown the first time their stretch of road is driven.
  ambulance:{name:'구급차',text:'받으면 내구도가 찬다',tone:'good'},
  mixer:{name:'레미콘',text:'받으면 통이 굴러간다',tone:'good'},
  carrier:{name:'카캐리어',text:'받으면 실린 차가 쏟아진다',tone:'good'},
  tow:{name:'견인차',text:'받으면 끌던 차와 함께 빙빙 돈다',tone:'good'},
  cash:{name:'현금 수송차',text:'받으면 부품을 얻는다',tone:'good'},
  barrier:{name:'공사 가림막',text:'박으면 내구도가 준다',tone:'bad'},
});

// Shared garage upgrades. `step` is what one level adds, in the unit shown.
const upgrade=spec=>Object.freeze(spec);
export const UPGRADES = Object.freeze({
  oil:upgrade({name:'오일 탱크',short:'오일',description:'오일을 더 많이 싣는다',maxLevel:12,unit:'',step:10}),
  hull:upgrade({name:'차체 보강',short:'내구도',description:'더 많이 버틴다',maxLevel:12,unit:'',step:10}),
  push:upgrade({name:'밀어내기',short:'밀어내기',description:'받은 차가 더 세게 날아간다',maxLevel:5,unit:'단',step:1}),
  recovery:upgrade({name:'부품 회수',short:'부품 회수',description:'부품을 더 많이 얻는다',maxLevel:8,unit:'%',step:10}),
  fever:upgrade({name:'부스터 연장',short:'부스터 시간',description:'부스터가 더 오래 간다',maxLevel:8,unit:'초',step:.3}),
  charge:upgrade({name:'부스터 충전',short:'부스터 충전',description:'부스터가 더 빨리 찬다',maxLevel:8,unit:'%',step:5}),
  refuel:upgrade({name:'주유 호스',short:'주유량',description:'주유차에서 오일을 더 받는다',maxLevel:6,unit:'',step:1}),
  armor:upgrade({name:'범퍼 장갑',short:'범퍼',description:'트럭·순찰차에 덜 다친다',maxLevel:8,unit:'%',step:4}),
});

export const vehicleById = id => VEHICLES.find(car => car.id === id);

const round=v=>Math.round(v*1000)/1000;
export function runStats(profile) {
  const car=vehicleById(profile.selectedCar) ?? VEHICLES[0],level=profile.levels;
  const traits={
    reach:car.reach??0,thrift:car.thrift??0,pace:car.pace??0,grip:car.grip??0,patrolRam:car.patrolRam===true,truckRam:car.truckRam===true,stomp:car.stomp??0,patrolLuck:car.patrolLuck??0,patrolCharge:car.patrolCharge??0,fuelLuck:car.fuelLuck??0,bowlRam:car.bowlRam??0,feverBlast:car.feverBlast??0,
    fever:round((car.fever??0)+(level.fever??0)*.3),
    charge:round((car.charge??0)+(level.charge??0)*.05),
    refuel:(car.refuel??0)+(level.refuel??0),
    // Armour stacks by what gets through, so two sources never reach 100%.
    armor:round(1-(1-(car.armor??0))*(1-(level.armor??0)*.04)),
  };
  return {
    oil:car.oil+level.oil*10,
    hull:car.hull+level.hull*10,
    chainLimit:car.chain+level.push,
    rewardBonus:level.recovery*10+(car.bonus??0),
    vehicleId:car.id,
    ...Object.fromEntries(['reach','fever','charge','armor','refuel','thrift','pace','grip','patrolRam','truckRam','fuelLuck','bowlRam','feverBlast','stomp','patrolLuck','patrolCharge'].filter(key=>traits[key]).map(key=>[key,traits[key]])),
  };
}
