// In-game localization for Crash Run (Korean on Korean devices, English everywhere else).
// Override with ?lang=en or ?lang=ko for testing. In Node without a browser, defaults to 'ko'.
import {VEHICLES,UPGRADES,GUIDE,LESSONS,NAMES} from './catalog.js';
import {ZONES,PERKS} from './sim.js';

export function detectLang(search=globalThis.location?.search,nav=globalThis.navigator){
  if(typeof search==='string'&&search){
    const forced=new URLSearchParams(search).get('lang')?.toLowerCase();
    if(forced==='ko'||forced==='en')return forced;
  }
  if(!globalThis.window)return 'ko';
  const tag=(nav?.languages?.[0]||nav?.language||'').toLowerCase();
  return tag.startsWith('ko')?'ko':'en';
}

export const LANG=detectLang();
export const isEn=LANG==='en';

export const EN_VEHICLES=Object.freeze({
  starter:{name:'Bumper',tagline:'Balanced'},
  ranger:{name:'Cruiser',tagline:'Long Range',trait:'Larger oil tank · Lighter hull'},
  bulldog:{name:'Bulldog',tagline:'Heavy Hull',trait:'Tough frame · Launches cars harder'},
  taxi:{name:'Cabby',tagline:'Salvager',trait:'Earns more parts per run'},
  dozer:{name:'Plow',tagline:'Wide Ram',trait:'Straddling lanes hits two lanes at once'},
  drum:{name:'Tanker',tagline:'Fuel Finder',trait:'More fuel trucks · Smaller oil tank'},
  siren:{name:'Siren',tagline:'Interceptor',trait:'More patrol cars · Ramming sweeps ahead & charges booster'},
  rocket:{name:'Blaze',tagline:'Booster',trait:'Booster opens with a blast and lasts longer'},
  minibus:{name:'Minibus',tagline:'Chain',trait:'Rammed cars plow down lanes like a bus'},
  monster:{name:'Stomper',tagline:'Armored',trait:'Shockwave knocks adjacent lanes · Less hazard damage'},
  hauler:{name:'Hauler',tagline:'Juggernaut',trait:'Slower · Pushes straight through trucks & patrols'},
  racer:{name:'Bolt',tagline:'Speedster',trait:'Blazing fast · Heavy oil burn & light hull'},
});

export const EN_UPGRADES=Object.freeze({
  oil:{name:'Oil Tank',short:'Oil',description:'Carry more oil',unit:''},
  hull:{name:'Armor Frame',short:'Hull',description:'Survive more hits',unit:''},
  push:{name:'Ram Power',short:'Push',description:'Launch cars harder',unit:''},
  recovery:{name:'Part Salvage',short:'Salvage',description:'Earn more parts',unit:'%'},
  fever:{name:'Booster Time',short:'Booster',description:'Booster lasts longer',unit:'s'},
  charge:{name:'Booster Charge',short:'Charge',description:'Booster fills faster',unit:'%'},
  refuel:{name:'Fuel Hose',short:'Refuel',description:'More oil from fuel trucks',unit:''},
  armor:{name:'Heavy Bumper',short:'Bumper',description:'Less truck & patrol damage',unit:'%'},
});

export const EN_NAMES=Object.freeze({
  compact:'Compact',van:'Van',truck:'Truck',tanker:'Tanker',bus:'Bus',patrol:'Patrol Car',
  fuel:'Fuel Truck',racer:'Sports Car',carrier:'Car Carrier',mixer:'Cement Mixer',
  tow:'Tow Truck',ambulance:'Ambulance',cash:'Cash Van',barrier:'Road Barrier',
});

export const EN_ZONES=Object.freeze({
  city:'City',industry:'Industrial',highway:'Highway',works:'Roadworks',checkpoint:'Checkpoint',classic:'Classic Road',
});

export const EN_PROCESSIONS=Object.freeze({
  buses:'Bus Convoy',convoy:'Tanker Convoy',trucks:'Truck Line',racers:'Sports Pack',patrols:'Roadblock',works:'Lane Works',
});

export const EN_PERKS=Object.freeze({
  ram:{name:'Steel Bumper',desc:'Rammed cars fly 25% harder'},
  heavy:{name:'Heavy Hit',desc:'Chain wrecks carry farther'},
  wide:{name:'Wide Fender',desc:'Wider ram hitbox'},
  ignite:{name:'Spark Chain',desc:'Chained wrecks trigger mini blasts'},
  siphon:{name:'Fuel Siphon',desc:'Gain more oil from traffic'},
  armor:{name:'Armor Plate',desc:'Less damage from trucks & patrols'},
  nitro:{name:'Nitro',desc:'Booster lasts longer'},
  repair:{name:'Quick Repair',desc:'Restore hull now'},
});

export const EN_LESSONS=Object.freeze({
  compact:{name:'Compact',text:'Ram straight in',tone:'good'},
  truck:{name:'Truck',text:'Dodge — drains hull',tone:'bad'},
  fuel:{name:'Fuel Truck',text:'Ram to refill oil',tone:'good'},
  bus:{name:'Bus',text:'Plows down the whole lane',tone:'good'},
  tanker:{name:'Tanker',text:'Explodes on impact',tone:'good'},
  racer:{name:'Sports Car',text:'Ricochets across all lanes',tone:'good'},
  patrol:{name:'Patrol Car',text:'Dodge — drains hull',tone:'bad'},
  ambulance:{name:'Ambulance',text:'Ram to repair hull',tone:'good'},
  mixer:{name:'Cement Mixer',text:'Drops a rolling drum',tone:'good'},
  carrier:{name:'Car Carrier',text:'Spills four cars ahead',tone:'good'},
  tow:{name:'Tow Truck',text:'Spins and sweeps nearby lanes',tone:'good'},
  cash:{name:'Cash Van',text:'Ram for extra parts',tone:'good'},
  barrier:{name:'Road Barrier',text:'Dodge — drains hull',tone:'bad'},
});

export const EN_GUIDE=Object.freeze([
  Object.freeze({title:'One Rule',tone:'key',rows:Object.freeze([
    {name:'No ⚠ mark',text:'Ram it'},
    {name:'⚠ marked',text:'Dodge — or smash during Booster'},
  ])}),
  Object.freeze({title:'Basics',tone:'rules',rows:Object.freeze([
    {name:'Steer',text:'Drag left or right to ram traffic'},
    {name:'Oil',text:'Drains over time · 0 ends the run'},
    {name:'Hull',text:'Drops on ⚠ hits · 0 ends the run'},
    {name:'Booster',text:'Fills on wrecks · smashes everything'},
    {name:'Stages',text:'After Booster, advance & pick an upgrade'},
    {name:'Parts',text:'Earned from wrecks · spend in the garage'},
  ])}),
  Object.freeze({title:'Target Traffic',tone:'good',rows:Object.freeze([
    {type:'fuel',name:'Fuel Truck',text:'Oil +'},
    {type:'ambulance',name:'Ambulance',text:'Hull +'},
    {type:'cash',name:'Cash Van',text:'Parts +'},
    {type:'bus',name:'Bus',text:'Plows down its lane'},
    {type:'tanker',name:'Tanker',text:'Explodes nearby cars'},
    {type:'racer',name:'Sports Car',text:'Pinballs across 3 lanes'},
    {type:'carrier',name:'Car Carrier',text:'Spills loaded cars'},
    {type:'mixer',name:'Cement Mixer',text:'Drum rolls two lanes wide'},
    {type:'tow',name:'Tow Truck',text:'Spins to clear lanes'},
    {type:'compact',name:'Compact · Van',text:'Flies forward to chain-wreck'},
  ])}),
  Object.freeze({title:'⚠ Hazards',tone:'bad',rows:Object.freeze([
    {type:'truck',name:'Truck',text:'Heavy hull damage'},
    {type:'patrol',name:'Patrol Car',text:'Weaves across lanes · hull damage'},
    {type:'barrier',name:'Road Barrier',text:'Blocks a lane · hull damage'},
  ])}),
  Object.freeze({title:'Road Zones · Start in City, shift every stage',tone:'rules',rows:Object.freeze(
    ZONES.map(z=>({name:EN_ZONES[z.id]||z.name,text:z.stars.map(t=>EN_NAMES[t]||NAMES[t]).join(' · ')}))
  )}),
]);

const KO_PROCESSIONS=Object.freeze({buses:'버스 행렬',convoy:'유조차 호송',trucks:'트럭 대열',racers:'스포츠카 무리',patrols:'검문',works:'차선 공사'});

const SAVE_WARNINGS_EN=Object.freeze({
  '이 브라우저에서는 저장할 수 없어요. 이번 탭에서만 진행이 유지됩니다.':'Browser storage is unavailable. Progress will stay for this tab only.',
  '저장한 기록을 읽지 못했어요. 원본은 보존하고 이번 탭에서만 진행합니다.':'Could not read saved progress. Keeping original data; progress stays in this tab.',
  '저장 공간을 사용할 수 없어요. 이번 탭에서만 진행이 유지됩니다.':'Storage space is unavailable. Progress will stay for this tab only.',
});

export const carInfo=car=>isEn?{...car,...(EN_VEHICLES[car.id]||{})}:car;
export const upgradeInfo=kind=>isEn?{...UPGRADES[kind],...(EN_UPGRADES[kind]||{})}:UPGRADES[kind];
export const trafficName=type=>isEn?(EN_NAMES[type]||NAMES[type]||type):(NAMES[type]||type);
export const zoneName=zone=>isEn?(EN_ZONES[zone?.id]||zone?.name||''):(zone?.name||'');
export const processionName=name=>isEn?(EN_PROCESSIONS[name]||name):(KO_PROCESSIONS[name]||name);
export const perkInfo=def=>isEn&&def?{...def,...(EN_PERKS[def.id]||{})}:def;
export const lessonInfo=type=>isEn?EN_LESSONS[type]:LESSONS[type];
export const guideData=()=>isEn?EN_GUIDE:GUIDE;
export const saveWarningText=msg=>!msg?'':isEn?(SAVE_WARNINGS_EN[msg]||msg):msg;

export const UI=Object.freeze(isEn?{
  title:'Crash Run · Traffic Smash',
  bootTitle:'Crash Run',
  adStandin:'Test Ad Slot',
  webglFatal:'Could not start 3D graphics. Enable hardware acceleration in a modern browser and reload.',
  crashPrefix:'Something went wrong. ',
  reload:'Restart',
  soundFailed:'Could not enable sound',
  controlCoarse:'Drag left or right to steer',
  controlFine:'← → / A D / Drag',
  levelOf:(l,m)=>`Lv.${l} / ${m}`,
  costLabel:(l,m,capped,cost)=>`${l}/${m} · `+(capped?'MAX':`${cost} parts`),
  allMaxed:'All maxed',
  readyCount:n=>`${n} ready now`,
  needMore:n=>`${n} parts to next`,
  upgradeTitle:name=>`${name}`,
  buying:'Upgrading…',
  maxDone:'Maxed Out',
  buyNow:'Upgrade',
  shortParts:n=>`Need ${n} more parts`,
  maxLevel:'Max level',
  upgradeHint:'Shared by all cars · Active next run',
  upgradedToast:(name,a,b)=>`${name} ${a} → ${b}`,
  oil:'Oil',
  hull:'Hull',
  selected:'Active',
  select:'Select',
  armBuy:'Tap again to buy',
  buyCarCost:c=>`${c} parts · Buy`,
  carSelected:name=>`${name} selected`,
  partsChanged:'Parts balance changed',
  partsBalance:n=>`Parts: ${n.toLocaleString()}`,
  carAlt:name=>`${name} car`,
  pause:'Pause',
  resume:'Resume',
  stageWrecked:(st,k)=>`Stage ${st} · ${k} wrecked`,
  pausedTitle:'Paused',
  continueArrow:'Resume →',
  retire:'End & Cash Out',
  carWrecked:'Car Wrecked',
  outOfOil:'Out of Oil',
  runComplete:'Run Complete',
  wreckedTitle:k=>`${k.toLocaleString()} Wrecked`,
  continueRun:'Continue',
  continueAdAria:'Watch ad to continue',
  quit:'Give Up',
  countUnit:n=>`${n}`,
  timesUnit:n=>`${n}`,
  doubleParts:'Parts ×2',
  doubleAdAria:'Watch ad for 2x parts',
  doubleDone:'✓ Parts ×2 Claimed',
  newRecord:'New Best',
  bestRecord:b=>`Best ${b.toLocaleString()}`,
  garageArrow:'Garage →',
  driveAgain:'Drive Again',
  scoreHud:k=>k.toLocaleString(),
  feverCombo:k=>`Booster ${k}`,
  streakCombo:c=>`${c} Streak`,
  endingSoon:'Ending Soon',
  smashAll:'Smash All',
  boosterLeft:sec=>`Booster · ${sec}s`,
  boosterReady:'Booster Ready',
  stageClear:'Stage Clear',
  stageNum:st=>`Stage ${st}`,
  valueOf:(v,max)=>`${v} of ${max}`,
  boosterLeftAria:sec=>`Booster ${sec}s left`,
  boosterReadyAria:'Booster ready on next hit',
  percentAria:p=>`${p}%`,
  instant:'Instant',
  perkEquipped:name=>`${name} equipped`,
  tankerBlast:n=>`Tanker Blast · ${n}`,
  crashNotice:(name,dmg)=>`${name} Hit · Hull −${dmg}`,
  refuelFloat:n=>`Oil +${n}`,
  repairFloat:n=>`Hull +${n}`,
  cashFloat:n=>`Parts +${n}`,
  spillWord:'Spill!',
  whipWord:'Whip!',
  strikeWord:n=>`${n}!`,
  boosterReadyBanner:'Booster Ready!',
  boosterReadyDetail:'Next hit · Smash everything',
  boosterBanner:'BOOSTER!',
  boosterWarn:'Booster ending soon',
  boosterEnd:k=>`Booster over · ${k}`,
  lowOil:'Low Oil · Hit Fuel Truck',
  perfLine:(fps,min,cars,q)=>`${fps}fps · min ${min} · cars ${cars} · q${q}`,
}:{
  title:'크래시 런 · 들이받아 연쇄로',
  bootTitle:'크래시 런',
  adStandin:'광고 자리 (시험)',
  webglFatal:'3D 화면을 열지 못했습니다. 최신 브라우저에서 하드웨어 가속을 켜고 다시 열어 주세요.',
  crashPrefix:'문제가 생겼습니다. ',
  reload:'다시 시작',
  soundFailed:'소리를 켤 수 없음',
  controlCoarse:'화면을 좌우로 드래그',
  controlFine:'← → / A D / 드래그',
  levelOf:(l,m)=>`${l} / ${m}단계`,
  costLabel:(l,m,capped,cost)=>`${l}/${m} · `+(capped?'MAX':cost+' 부품'),
  allMaxed:'전부 최대',
  readyCount:n=>`지금 ${n}개 가능`,
  needMore:n=>`다음 강화까지 부품 ${n}개`,
  upgradeTitle:name=>name+' 강화',
  buying:'강화 중…',
  maxDone:'최대 강화 완료',
  buyNow:'강화하기',
  shortParts:n=>`부품 ${n}개 부족`,
  maxLevel:'최대 단계',
  upgradeHint:'모든 차량 공통 · 다음 출발부터',
  upgradedToast:(name,a,b)=>`${name} ${a} → ${b}`,
  oil:'오일',
  hull:'내구도',
  selected:'사용 중',
  select:'선택',
  armBuy:'한 번 더 누르면 구매',
  buyCarCost:c=>`${c} 부품 · 구매`,
  carSelected:name=>name+' 선택',
  partsChanged:'보유 부품이 바뀌었습니다',
  partsBalance:n=>'보유 부품 '+n+'개',
  carAlt:name=>`${name} 실제 차량`,
  pause:'일시정지',
  resume:'계속',
  stageWrecked:(st,k)=>`${st}단계 · ${k}대`,
  pausedTitle:'일시정지',
  continueArrow:'계속 →',
  retire:'주행 마치고 정산',
  carWrecked:'차가 부서짐',
  outOfOil:'오일 바닥',
  runComplete:'주행 완료',
  wreckedTitle:k=>`부순 차 ${k}대`,
  continueRun:'이어 달리기',
  continueAdAria:'광고 보고 이어 달리기',
  quit:'그만하기',
  countUnit:n=>`${n}대`,
  timesUnit:n=>`${n}회`,
  doubleParts:'부품 ×2',
  doubleAdAria:'광고 보고 부품 두 배',
  doubleDone:'✓ 부품 ×2 받음',
  newRecord:'최고 기록',
  bestRecord:b=>`최고 ${b}대`,
  garageArrow:'차고 →',
  driveAgain:'다시 달리기',
  scoreHud:k=>k.toLocaleString()+'대',
  feverCombo:k=>`부스터 ${k}대`,
  streakCombo:c=>`${c}대 연속`,
  endingSoon:'곧 종료',
  smashAll:'전부 부순다',
  boosterLeft:sec=>`부스터 · ${sec}초`,
  boosterReady:'부스터 준비',
  stageClear:'단계 통과',
  stageNum:st=>`${st}단계`,
  valueOf:(v,max)=>`${max} 중 ${v}`,
  boosterLeftAria:sec=>`부스터 ${sec}초 남음`,
  boosterReadyAria:'다음 충돌에 부스터',
  percentAria:p=>`${p}퍼센트`,
  instant:'즉시',
  perkEquipped:name=>name+' 장착',
  tankerBlast:n=>`유조차 폭발 · ${n}대`,
  crashNotice:(name,dmg)=>`${name} 충돌 · 내구도 −${dmg}`,
  refuelFloat:n=>`오일 +${n}`,
  repairFloat:n=>`내구도 +${n}`,
  cashFloat:n=>`부품 +${n}`,
  spillWord:'쏟아진다!',
  whipWord:'휘두른다!',
  strikeWord:n=>`${n}대!`,
  boosterReadyBanner:'부스터 준비!',
  boosterReadyDetail:'다음 충돌부터 · 전부 부순다',
  boosterBanner:'부스터!',
  boosterWarn:'부스터 곧 종료',
  boosterEnd:k=>`부스터 끝 · ${k}대`,
  lowOil:'오일 부족 · 주유차',
  perfLine:(fps,min,cars,q)=>`${fps}fps · 최저 ${min} · 차 ${cars} · 화질 ${q}`,
});

export function applyStaticDom(doc=globalThis.document){
  if(!doc)return;
  doc.documentElement.lang=LANG;
  doc.title=UI.title;
  if(!isEn)return;
  const set=(sel,text)=>{const el=doc.querySelector(sel);if(el)el.textContent=text;};
  const html=(sel,markup)=>{const el=doc.querySelector(sel);if(el)el.innerHTML=markup;};
  const attr=(sel,name,val)=>{const el=doc.querySelector(sel);if(el)el.setAttribute(name,val);};

  set('#boot b',UI.bootTitle);
  html('.intro .wordmark','CRASH<span>RUN</span><small>TRAFFIC SMASH</small>');
  set('.intro .eyebrow','Ram one car, send the whole lane flying.');
  html('.intro h1','Traffic<br><em>Smash</em>');
  set('.intro .lead','3-lane jam · Chain wrecks · Upgrade every stage');
  const guideRows=doc.querySelectorAll('.intro .guide p');
  if(guideRows[0])guideRows[0].innerHTML='<b>← → / A D</b><span>Steer</span>';
  if(guideRows[1])guideRows[1].innerHTML='<b>Drag screen</b><span>Steer</span>';
  if(guideRows[2])guideRows[2].innerHTML='<b>P / Esc</b><span>Pause</span>';
  html('.intro .study-note','<strong>Dodge</strong> Trucks · Patrol cars · Barriers<br><strong>Ram</strong> Tankers · Buses · Sports cars · Fuel trucks');
  set('.intro .footnote','Saved locally in this browser');

  attr('#game','aria-label','Crash Run');
  attr('#view','aria-label','3D road steered with arrow keys or drag');
  set('.garage-top p','CRASH RUN');
  set('#garage-title','Garage');
  set('.wallet > span','Parts');
  set('#settings-open','Settings');
  set('#help-open','Help');
  html('#vehicle-open .vehicle-link','Cars <span aria-hidden="true">›</span>');
  set('#upgrades-open .vehicle-summary > strong','Upgrades');
  html('#upgrades-open .vehicle-link','Upgrade <span aria-hidden="true">›</span>');
  html('#start','Drive <span>→</span>');

  const resSpans=doc.querySelectorAll('.hud .resource > span');
  if(resSpans[0])resSpans[0].textContent='Oil';
  if(resSpans[1])resSpans[1].textContent='Hull';
  attr('#oil-meter','aria-label','Oil');
  attr('#hull-meter','aria-label','Hull');
  set('.hud .score small','Wrecked');
  set('#score','0');
  attr('#drive-meter','aria-label','Booster gauge');
  set('#heat-label','Streak');
  attr('.toolbar','aria-label','Play controls');
  set('#pause','Pause');

  set('#perk-title','Pick an Upgrade');
  set('#overlay-label','CRASH RUN');
  set('#overlay-title','Crash Run');
  const resLabels=doc.querySelectorAll('#results > div > span');
  if(resLabels[0])resLabels[0].textContent='Stage';
  if(resLabels[1])resLabels[1].textContent='Max Chain';
  if(resLabels[2])resLabels[2].textContent='Refuels';
  if(resLabels[3])resLabels[3].textContent='Crashes';
  html('#reward > span','<img src="assets/ui/token.png" alt="" width="40" height="30">Parts');
  attr('#double','aria-label',UI.doubleAdAria);
  html('#primary','Drive <span>→</span>');
  set('#restart','Restart');

  set('#settings-title','Settings');
  attr('#settings-close','aria-label','Close settings');
  set('#set-sound + span','Sound');
  set('#set-music + span','Music');
  set('#set-zone-cards + span','New car tips');
  set('#set-haptic + span','Haptics');
  set('#set-all-cars + span','Try all cars (dev)');
  set('#set-perf + span','Show FPS (dev)');
  set('#set-classic + span','Classic road (dev)');
  set('#set-test-ads + span','Test ad slots (dev)');
  set('#ad-privacy','Ad privacy settings');
  set('#privacy-link','Privacy Policy');
  const ver=doc.getElementById('version');
  if(ver)ver.textContent=ver.textContent.replace(/^크래시 런/,'Crash Run');

  set('#help-title','Help');
  attr('#help-close','aria-label','Close help');
  set('#tutorial-again','Replay Tutorial');

  attr('#upgrade-close','aria-label','Close upgrade');
  const dts=doc.querySelectorAll('#upgrade .purchase-rows dt');
  if(dts[0])dts[0].textContent='Parts';
  if(dts[1])dts[1].textContent='Cost';

  set('#upgrades-title','Upgrades');
  attr('#upgrades-close','aria-label','Close upgrades');
  const upDesc=doc.querySelector('#upgrades .vehicles-description');
  if(upDesc)upDesc.innerHTML='Shared by all cars · Parts <b id="upgrades-parts">0</b>';
  attr('#upgrade-cards','aria-label','Vehicle upgrades');

  set('#vehicles-title','Vehicles');
  attr('#vehicles-close','aria-label','Close vehicles');
  set('#vehicles .vehicles-description','Upgrades apply to all cars');
}
