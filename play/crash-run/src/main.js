import {ZONES,zoneOf,teach,revive,createRun,step,STEP,TYPES,LANES,ROW_GAP,PERKS,choosePerk,feverLength,clamp,addTarget,heatStage} from './sim.js';
import {World} from './scene.js';
import {Sound} from './audio.js';
import {Music} from './music.js';
import {Ads} from './ads.js';
import {AdMobProvider,nativeAdsAvailable} from './admob.js';
import {Progress,SAVE_KEY,quote,carQuote} from './progress.js';
import {VEHICLES,UPGRADES,GUIDE,LESSONS,NAMES,vehicleById,runStats} from './catalog.js';
import {UI,applyStaticDom,carInfo,upgradeInfo,trafficName,zoneName,processionName,perkInfo,lessonInfo,guideData,saveWarningText} from './i18n.js';

applyStaticDom();

const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const SETTINGS_KEY='wreck-run.settings.v1';
// A release build hides the test switches and ignores their saved values.
const releaseBuild=document.querySelector('meta[name="build"]')?.content==='release';
const settings={sound:true,haptic:true,tutored:false,allCars:false,tryCar:null,music:true,perf:false,testAds:false,seen:[],classic:false,zoneCards:true,zoneSeen:{}};
const ads=new Ads(()=>settings.testAds&&!releaseBuild);
// In the iOS app, rewarded ads come from AdMob; the game sound pauses while one plays.
// The recording build (RECORDING=1: release build with Google's test ads) and ATT=1 dev builds mark it in a meta tag named ads (tools/build-app.js).
// Release and recording builds ask for tracking at launch; dev builds only with ATT=1.
const adMode=document.querySelector('meta[name="ads"]')?.content||'';
const admob=nativeAdsAvailable()?new AdMobProvider({release:releaseBuild&&adMode!=='test',ask:releaseBuild||adMode==='ask',onAdStart:()=>sound.pauseForAd(),onAdEnd:()=>sound.resumeAfterAd()}):null;
if(admob){ads.use(admob);admob.start().then(()=>{$('ad-privacy').hidden=!admob.privacyOptions;});}
try{const saved=JSON.parse(localStorage.getItem(SETTINGS_KEY));for(const key of ['sound','haptic','tutored','allCars','music','perf','testAds','classic','zoneCards'])if(typeof saved?.[key]==='boolean')settings[key]=saved[key];if(typeof saved?.tryCar==='string')settings.tryCar=saved.tryCar;if(saved?.zoneSeen&&typeof saved.zoneSeen==='object')for(const z of ZONES)if(Number.isInteger(saved.zoneSeen[z.id]))settings.zoneSeen[z.id]=saved.zoneSeen[z.id];if(Array.isArray(saved?.seen))settings.seen=saved.seen.filter(x=>typeof x==='string').slice(0,20);}catch{}
const options={impact:'full',shake:!reduced,speedfx:!reduced,reduced};
// "진동" is the device motor only; the camera shake stays on.
// In the app shell the phone's own haptics are used; iOS has no web vibration.
// The shell's bridge takes the call directly; without a bundler no plugin object is registered.
const nativeHaptics=()=>window.Capacitor?.isNativePlatform?.()&&typeof window.Capacitor.nativePromise==='function';
const buzz=ms=>{if(!settings.haptic)return;try{if(nativeHaptics())window.Capacitor.nativePromise('Haptics','impact',{style:ms>=40?'HEAVY':ms>=25?'MEDIUM':'LIGHT'}).catch(()=>{});else if(!reduced)navigator.vibrate?.(ms);}catch{}};
const sound=new Sound(),music=new Music(sound),progress=new Progress(()=>window.localStorage,navigator.locks);
// `held`: a test hook freezes the game where it is (rules and effects) while it keeps being drawn, for screenshots.
let held=false;
let world,s=createRun(),mode='garage',last=0,accumulator=0,noticeUntil=0,endDelay=0,hudTime=0,frames=0,totalFrameMs=0,lastInput=null;
let bannerUntil=0,bestBefore=0,doubled=false,armedCar=null,armTimer=0;const perf={n:0,t:0,worst:0};
let settlement=null,lastReward=0,activeUpgrade=null,buying=false,garageFeedback='';
let lastRamSound=0,lastChainSound=0,lastStrikeSound=0,lowOilAt=0;let oilPulse=0;
const input={axis:0,targetX:null},keys=new Set();let drag=null;
s.status='garage';
try{world=new World($('view'));}catch(error){$('fatal').hidden=false;$('fatal').textContent=UI.webglFatal;console.error(error);$('primary').disabled=true;$('start').disabled=true;}

function driveBanner(title,detail=''){
  const el=$('drive-banner');el.replaceChildren();el.classList.remove('lesson','good','bad','zone');const strong=document.createElement('strong');strong.textContent=title;el.append(strong);
  if(detail){const small=document.createElement('small');small.textContent=detail;el.append(small);}
  el.classList.add('visible');bannerUntil=performance.now()+1600;
}
function lessonBanner(type){
  const def=lessonInfo(type);if(!def)return;
  const el=$('drive-banner');el.replaceChildren();el.classList.remove('zone','good','bad');el.classList.add('lesson',def.tone);
  const img=document.createElement('img');img.src='assets/ui/traffic-'+type+'.png';img.alt='';
  const strong=document.createElement('strong');strong.textContent=def.name;const small=document.createElement('small');small.textContent=def.text;
  el.append(img,strong,small);el.classList.add('visible');bannerUntil=performance.now()+2500;
}
// Entering a stretch of road: its name. The first time, its new cars are met one by one on a
// clear road, each with its card (the `lesson` events), the way the opening introduction works.
function announceZone(){
  const zone=zoneOf(s);world.setZone(zone.id==='classic'?'city':zone.id);
  if(s.tutorial||s.classic)return;
  driveBanner(zoneName(zone));
  if(!settings.zoneCards||settings.zoneSeen[zone.id])return;
  settings.zoneSeen={...settings.zoneSeen,[zone.id]:1};applySettings();teach(s);
}
function clearCues(){sound.cancelCues?.();$('notice').classList.remove('visible');$('drive-banner').classList.remove('visible');$('challenge-hint').hidden=true;$('perks').hidden=true;}
function clearInput(){keys.clear();input.axis=0;input.targetX=null;drag=null;}
// A rewarded ad is marked by a small video icon on its button (the ad must be announced before the tap).
const AD_ICON='<svg class="ad-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="4" fill="currentColor" opacity=".22"/><rect x="2" y="4" width="20" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8.5v7l6-3.5z" fill="currentColor"/></svg>';
function showOverlay(label,title,copy,button){$('primary').removeAttribute('aria-label');$('overlay-label').textContent=label;$('overlay-title').textContent=title;$('overlay-copy').textContent=copy;$('primary').textContent=button;$('overlay').hidden=false;$('primary').focus({preventScroll:true});}
function notice(text){$('notice').textContent=text;$('notice').classList.add('visible');noticeUntil=performance.now()+1300;}
// "모든 차 타 보기": every car is selectable for trying out. The save itself is untouched.
const view=()=>{const p=progress.snapshot();if(!settings.allCars)return p;return {...p,unlockedCars:VEHICLES.map(car=>car.id),selectedCar:vehicleById(settings.tryCar)?settings.tryCar:p.selectedCar};};
const runCaps=()=>runStats(view());
// The first run opens with the scripted introduction; ?tutorial=off is for automated checks.
const tutorialOff=new URLSearchParams(location.search).get('tutorial')==='off';
const newRun=()=>{const run=createRun(crypto.getRandomValues(new Uint32Array(1))[0],{...runCaps(),classic:settings.classic&&!releaseBuild,tutorial:!settings.tutored&&!tutorialOff});run.id=crypto.randomUUID();return run;};
const seconds=value=>value.toFixed(1)+'초';
const controlHint=matchMedia('(pointer: coarse)').matches?UI.controlCoarse:UI.controlFine;
// One tile per shared upgrade; a new entry in UPGRADES shows up here by itself.
const upgradeArt=kind=>'assets/ui/'+(kind==='recovery'?'parts':kind)+'.png';
const upgradeValue=(kind,v)=>{const u=upgradeInfo(kind).unit;return v===null?'MAX':v===0?'0'+u:(['recovery','fever','charge','refuel'].includes(kind)?'+':kind==='armor'?'−':'')+v+u;};
$('upgrade-cards').innerHTML=Object.keys(UPGRADES).map(kind=>{const def=upgradeInfo(kind);return `<button class="upgrade-card ${kind}-card" id="upgrade-${kind}" type="button"><img class="resource-icon" src="${upgradeArt(kind)}" alt="" width="56" height="42"><span class="upgrade-name"><strong>${def.name}</strong><small>${def.description}</small></span><b id="garage-${kind}"></b><small id="${kind}-level"></small><span class="card-cost" id="${kind}-cost"></span></button>`;}).join('');
function updateGarage(){
  const p=view();$('parts').textContent=p.parts.toLocaleString();
  for(const key of Object.keys(UPGRADES)){
    const q=quote(p,key);$('garage-'+key).textContent=['oil','hull','push'].includes(key)?q.current:upgradeValue(key,q.current);$(key+'-level').textContent=UI.levelOf(q.level,q.maxLevel);
    $(key+'-cost').textContent=UI.costLabel(q.level,q.maxLevel,q.capped,q.cost);$('upgrade-'+key).classList.toggle('affordable',q.affordable);
  }
  $('upgrades-parts').textContent=p.parts.toLocaleString();
  const car=carInfo(vehicleById(p.selectedCar)),stats=runStats(p);
  $('vehicle-portrait').src='assets/ui/car-'+car.id+'.png';$('vehicle-name').textContent=car.name;$('vehicle-tagline').textContent=car.tagline;
  if(mode==='garage')world?.setVehicle(p.selectedCar);
  const available=Object.keys(UPGRADES).map(k=>quote(p,k)).filter(q=>!q.capped),need=available.length?Math.min(...available.map(q=>q.cost))-p.parts:0;
  const ready=available.filter(q=>q.affordable).length;
  $('upgrades-summary').textContent=available.length===0?UI.allMaxed:ready?UI.readyCount(ready):UI.needMore(need);$('upgrades-open').classList.toggle('affordable',ready>0);
  $('garage-message').textContent=garageFeedback;
  $('garage-message').classList.toggle('success',!!garageFeedback);
  $('garage-help').textContent=controlHint;
  const warn=saveWarningText(progress.warning);
  $('save-warning').hidden=!warn;$('save-warning').textContent=warn;$('game').classList.toggle('has-save-warning',!!warn);
}
function garage(){
  const restoreFocus=mode==='over';
  clearCues();progress.refresh();mode='garage';s.status='garage';clearInput();accumulator=0;world?.reset();world?.setGarage(true);sound.drive(0,false);
  $('overlay').hidden=true;$('garage').hidden=false;$('game').classList.remove('paused');$('game').classList.add('in-garage');$('pause').disabled=true;
  $('floaters').replaceChildren();$('hit-word').classList.remove('pop');updateGarage();if(restoreFocus)$('start').focus({preventScroll:true});
}
function positionDialog(id){const r=$('game').getBoundingClientRect();$(id).style.left=(r.left+r.width/2)+'px';$(id).style.top=(r.top+r.height/2)+'px';$(id).style.width=Math.min(id==='vehicles'||id==='upgrades'?410:360,r.width-24)+'px';}
const positionUpgrade=()=>positionDialog('upgrade');
function updateUpgrade(){
  const p=view(),q=quote(p,activeUpgrade);if(!q)return;
  const def=upgradeInfo(activeUpgrade);$('upgrade-title').textContent=UI.upgradeTitle(def.name);$('capacity-label').textContent=def.name;
  $('upgrade-art').src=upgradeArt(activeUpgrade);$('upgrade-description').textContent=def.description;
  const format=v=>['oil','hull','push'].includes(activeUpgrade)&&v!==null?v+def.unit:upgradeValue(activeUpgrade,v);
  $('capacity-current').textContent=format(q.current);$('capacity-next').textContent=format(q.next);$('purchase-balance').textContent=p.parts.toLocaleString();$('purchase-cost').textContent=q.cost??'—';
  $('buy').disabled=buying||q.capped||!q.affordable;$('buy').textContent=buying?UI.buying:q.capped?UI.maxDone:q.affordable?UI.buyNow:UI.shortParts(q.cost-p.parts);
  $('purchase-hint').textContent=q.capped?UI.maxLevel:UI.upgradeHint;
}
async function openUpgrade(kind){if(mode!=='garage')return;progress.refresh();activeUpgrade=kind;$('upgrade').classList.remove('upgraded');updateUpgrade();positionUpgrade();$('upgrade').showModal();await sound.unlock();}
// The window stays open after a purchase: the part pops, bits fly off it and the number steps up.
function upgradeBurst(){
  const dialog=$('upgrade'),art=$('upgrade-art'),host=art.parentElement;
  dialog.classList.remove('upgraded');void dialog.offsetWidth;dialog.classList.add('upgraded');
  for(let i=0;i<12;i++){
    const bit=document.createElement('i'),angle=i/12*Math.PI*2+.3,reach=46+(i%3)*16;bit.className='spark';
    bit.style.left=(art.offsetLeft+art.offsetWidth/2-5)+'px';bit.style.top=(art.offsetTop+art.offsetHeight/2-5)+'px';
    bit.style.setProperty('--dx',Math.cos(angle)*reach+'px');bit.style.setProperty('--dy',Math.sin(angle)*reach+'px');bit.style.background=['#ffc93c','#f58a21','#fff3dc','#5fb04a'][i%4];
    bit.addEventListener('animationend',()=>bit.remove());host.append(bit);
  }
}
async function buy(){
  if(buying||mode!=='garage'||!activeUpgrade)return;
  buying=true;const kind=activeUpgrade;updateUpgrade();
  try{
    const result=await progress.buy(kind);
    if(result.ok){garageFeedback=UI.upgradedToast(upgradeInfo(kind).name,result.current,result.next);sound.upgrade();buzz(30);upgradeBurst();const wallet=document.querySelector('.wallet');wallet.classList.remove('bump');void wallet.offsetWidth;wallet.classList.add('bump');updateGarage();}
    else updateUpgrade();
  }finally{buying=false;if($('upgrade').open)updateUpgrade();}
}
function updateVehicles(){
  const p=view();
  $('vehicle-list').replaceChildren(...VEHICLES.map(rawCar=>{
    const car=carInfo(rawCar);
    const q=carQuote(p,car.id),stats=runStats({...p,selectedCar:car.id});
    const card=document.createElement('article');card.className='vehicle-card '+(q.selected?'selected':q.owned?'owned':'locked');card.dataset.car=car.id;
    card.innerHTML=`<img class="vehicle-swatch" data-car="${car.id}" src="assets/ui/car-${car.id}.png" alt="${UI.carAlt(car.name)}" width="112" height="84"><div class="vehicle-heading"><h3>${car.name}</h3><p>${car.tagline}${car.trait?' · '+car.trait:''}</p></div><dl class="vehicle-stats"><div><dt>${UI.oil}</dt><dd>${stats.oil}</dd></div><div><dt>${UI.hull}</dt><dd>${stats.hull}</dd></div></dl>`;
    const button=document.createElement('button');button.className='vehicle-action';button.dataset.car=car.id;
    button.textContent=q.selected?UI.selected:q.owned?UI.select:armedCar===car.id?UI.armBuy:UI.buyCarCost(q.cost);button.classList.toggle('armed',armedCar===car.id);
    button.disabled=buying||q.selected||(!q.owned&&!q.affordable);button.addEventListener('click',()=>chooseVehicle(car.id));
    card.append(button);return card;
  }));
}
async function chooseVehicle(id){
  if(mode!=='garage'||buying)return;
  const q=carQuote(view(),id);if(!q||q.selected)return;
  if(settings.allCars){settings.tryCar=id;applySettings();garageFeedback=UI.carSelected(carInfo(vehicleById(id)).name);sound.upgrade();$('vehicles').close();updateGarage();return;}
  // Buying a car takes a second press on the same button within a few seconds.
  if(!q.owned&&armedCar!==id){armedCar=id;clearTimeout(armTimer);armTimer=setTimeout(()=>{armedCar=null;if($('vehicles').open)updateVehicles();},3500);updateVehicles();return;}
  armedCar=null;clearTimeout(armTimer);
  buying=true;updateVehicles();
  try{
    const result=await(q.owned?progress.selectCar(id):progress.buyCar(id));
    if(result.ok){const car=carInfo(vehicleById(id));garageFeedback=UI.carSelected(car.name);sound.upgrade();$('vehicles').close();updateGarage();}
    else $('vehicle-feedback').textContent=UI.partsChanged;
  }finally{buying=false;if($('vehicles').open)updateVehicles();}
}
progress.onchange=()=>{updateGarage();if($('upgrade').open)updateUpgrade();if($('vehicles').open)updateVehicles();};
window.addEventListener('storage',event=>{if(event.key===SAVE_KEY||event.key===null){progress.refresh();garageFeedback='';progress.onchange();}});
window.addEventListener('resize',()=>{for(const id of ['upgrade','upgrades','vehicles','settings','help'])if($(id).open)positionDialog(id);});
async function start(){
  if(!world||!['garage','over'].includes(mode))return;mode='starting';$('start').disabled=true;await sound.unlock();progress.refresh();
  if(!sound.ready&&sound.enabled)notice(UI.soundFailed);
  clearCues();s=newRun();mode='running';settlement=null;lastReward=0;garageFeedback='';clearInput();world.reset();world.setVehicle(s.vehicleId);world.setGarage(false);accumulator=0;endDelay=0;
  $('garage').hidden=true;$('game').classList.remove('in-garage');$('reward').hidden=true;$('start').disabled=false;
  $('overlay').hidden=true;$('results').hidden=true;$('restart').hidden=true;$('floaters').replaceChildren();$('hit-word').classList.remove('pop');$('pause').disabled=false;$('pause').textContent=UI.pause;$('game').classList.remove('paused');
  if(s.script.length)notice(controlHint);announceZone();updateHUD();if(document.hidden)pause();
}
function pause(){
  if(mode!=='running')return;clearCues();mode='paused';s.status='paused';clearInput();accumulator=0;sound.drive(0,false);$('game').classList.add('paused');
  $('results').hidden=true;$('result-car').hidden=true;$('reward').hidden=true;$('double').hidden=true;showOverlay(UI.stageWrecked(s.stage,s.kills),UI.pausedTitle,perkSummary(),UI.continueArrow);$('restart').hidden=false;$('restart').textContent=UI.retire;$('pause').textContent=UI.resume;
}
async function resume(){if(mode!=='paused')return;await sound.unlock();if(mode!=='paused')return;mode='running';s.status='running';last=performance.now();accumulator=0;clearInput();$('overlay').hidden=true;$('game').classList.remove('paused');$('pause').textContent=UI.pause;}
// Out of oil or hull, once per run and only when an ad can be shown: the choice to watch one and carry on.
function offerRevive(reason){
  if(mode!=='running'||s.revived||!['oil','hull'].includes(reason)||!ads.available('revive'))return false;
  clearCues();clearInput();sound.drive(0,false);mode='offer';accumulator=0;$('pause').disabled=true;
  $('results').hidden=true;$('result-car').hidden=true;$('reward').hidden=true;$('double').hidden=true;
  showOverlay(reason==='hull'?UI.carWrecked:UI.outOfOil,UI.wreckedTitle(s.kills),'',UI.continueRun);$('primary').insertAdjacentHTML('afterbegin',AD_ICON);$('primary').setAttribute('aria-label',UI.continueAdAria);$('restart').hidden=false;$('restart').textContent=UI.quit;
  return true;
}
async function acceptRevive(){
  if(mode!=='offer')return;mode='ad';$('primary').disabled=true;
  const earned=await ads.showRewarded('revive');$('primary').disabled=false;if(mode!=='ad')return;
  if(earned&&revive(s)){mode='running';last=performance.now();accumulator=0;clearInput();$('overlay').hidden=true;$('restart').hidden=true;$('pause').disabled=false;updateHUD();}
  else{mode='running';beginEnd(s.reason||'oil',true);}
}
function beginEnd(reason,final=false){
  if(!final&&offerRevive(reason))return;
  if(!['running','paused'].includes(mode))return;
  bestBefore=progress.snapshot().bestScore;clearCues();s.status='over';s.reason=reason;mode='ending';endDelay=.9;clearInput();sound.drive(0,false);$('pause').disabled=true;$('game').classList.remove('paused');$('overlay').hidden=true;
  // Settle immediately on termination, independently of the result animation.
  settlement=progress.reward(receiptOf(s));
}
// Parts are paid per car wrecked; the save keeps the count in its `score` field.
const receiptOf=run=>({id:run.id,status:run.status,score:run.kills,elapsed:run.elapsed,rewardBonus:run.rewardBonus,extra:run.extraParts||0});
async function end(){
  mode='settling';const receipt=await settlement;lastReward=receipt?.reward??0;
  mode='over';$('pause').disabled=true;$('results').hidden=false;$('result-kills').textContent=s.stage;$('result-cascade').textContent=UI.countUnit(s.bestCascade);$('result-refuels').textContent=UI.timesUnit(s.refuels);$('result-crashes').textContent=UI.timesUnit(s.crashes);
  $('reward').hidden=false;$('reward-parts').textContent='+'+lastReward;
  doubled=false;$('double').hidden=!(ads.available('double')&&lastReward>0);$('double').disabled=false;$('double').classList.remove('done');$('double').innerHTML=AD_ICON+UI.doubleParts;$('double').setAttribute('aria-label',UI.doubleAdAria);
  // Saves from before v0.10 kept points in this field; those are far above any car count.
  const known=bestBefore>0&&bestBefore<20000,record=s.kills>bestBefore||!known;
  const title=UI.wreckedTitle(s.kills);
  $('result-car').hidden=false;$('result-portrait').src='assets/ui/car-'+s.vehicleId+'.png';
  showOverlay(s.reason==='hull'?UI.carWrecked:s.reason==='oil'?UI.outOfOil:UI.runComplete,title,s.kills>0&&record?UI.newRecord:known?UI.bestRecord(bestBefore):'',UI.garageArrow);$('restart').hidden=false;$('restart').textContent=UI.driveAgain;updateGarage();
}
function updateHUD(){
  for(const key of ['oil','hull']){const value=Math.ceil(s[key]),max=key==='oil'?s.maxOil:s.maxHull;$(key+'-value').textContent=value;$(key+'-fill').style.width=(value/max*100)+'%';$(key+'-meter').setAttribute('aria-valuenow',value);$(key+'-meter').setAttribute('aria-valuemax',max);$(key+'-meter').setAttribute('aria-valuetext',UI.valueOf(value,max));$(key+'-meter').parentElement.classList.toggle('low',value<=max*.25);}
  // The oil bar turns orange, then red, as it runs down.
  {const share=s.oil/s.maxOil,g=$('game');g.classList.toggle('oil-low',share<=.4&&share>.2);g.classList.toggle('oil-critical',share<=.2);}
  $('score').textContent=UI.scoreHud(s.kills);$('speed').textContent=Math.round(s.speed*3.6);$('combo').textContent=s.feverRemaining>0?UI.feverCombo(s.feverKills):s.combo>=3?UI.streakCombo(s.combo):'';
  const fever=s.feverRemaining>0,openRoad=s.coasting&&s.clearAnnounced,stage=fever?3:heatStage(s.combo);
  $('game').dataset.stage=stage;$('game').classList.toggle('has-streak',s.combo>=2);
  $('game').classList.toggle('is-release',openRoad&&mode==='running');
  $('game').classList.toggle('is-fever',fever&&mode==='running');$('game').classList.toggle('is-fever-ending',fever&&s.feverRemaining<=1.5&&mode==='running');$('game').classList.toggle('is-ready',s.feverReady);
  $('game').classList.toggle('reduced-effects',reduced||options.impact==='light'||!options.speedfx);
  $('fever-status').hidden=!fever||mode!=='running';
  $('fever-status').textContent=s.feverRemaining<=1.5?UI.endingSoon:UI.smashAll;
  $('heat-label').textContent=fever?UI.boosterLeft(s.feverRemaining.toFixed(1)):s.feverReady?UI.boosterReady:s.coasting?UI.stageClear:UI.stageNum(s.stage);
  const charge=fever?s.feverRemaining/feverLength(s)*100:openRoad?s.coastRemaining/3.2*100:s.charge;
  $('heat-fill').style.width=charge+'%';$('drive-meter').setAttribute('aria-valuenow',Math.round(charge));
  $('drive-meter').setAttribute('aria-valuetext',fever?UI.boosterLeftAria(s.feverRemaining.toFixed(1)):s.feverReady?UI.boosterReadyAria:openRoad?UI.stageClear:UI.percentAria(Math.round(s.charge)));
  $('challenge-hint').hidden=true;
  $('streaks').style.opacity=options.speedfx&&mode==='running'?String(Math.min(.85,Math.max(0,(s.speed-22)/36)*.42*(openRoad?1.25:1))):'0';
}
function floaterAt(left,top,text,kind='refuel'){const el=document.createElement('span');el.className='floater '+kind;el.textContent=text;el.style.left=left+'%';el.style.top=top+'%';$('floaters').append(el);el.addEventListener('animationend',()=>el.remove(),{once:true});}
function floater(e,text,kind){const at=world.screenPoint(e.x,Math.min(e.z,2));floaterAt(clamp(at.x,12,88),clamp(at.y,18,80),text,kind);}
// Hitting a ⚠ car: the screen edge flashes red and the hull loss rises big from the car.
function hurtFlash(){let el=document.querySelector('.hurt-flash');if(!el){el=document.createElement('div');el.className='hurt-flash';document.querySelector('.game').append(el);}el.classList.remove('on');void el.offsetWidth;el.classList.add('on');}
// The refuel is shown where the oil is read: the bar jumps, glows and says how much.
function pulseOil(amount){
  const row=$('oil-meter').parentElement,tag=$('oil-gain');row.classList.remove('refuel');void row.offsetWidth;row.classList.add('refuel');
  tag.textContent='+'+amount;tag.classList.remove('show');void tag.offsetWidth;tag.classList.add('show');updateHUD();
  clearTimeout(oilPulse);oilPulse=setTimeout(()=>row.classList.remove('refuel'),750);
}
// Drops fly from the fuel car into the oil bar.
function pourOil(e,amount){
  if(reduced||options.impact!=='full'){pulseOil(amount);return;}
  const game=$('game').getBoundingClientRect(),bar=$('oil-meter').getBoundingClientRect(),from=world.screenPoint(e.x,Math.min(e.z,2));
  const x0=from.x/100*game.width,y0=from.y/100*game.height,x1=bar.left-game.left+bar.width*.75,y1=bar.top-game.top+bar.height/2;
  for(let i=0;i<7;i++){
    const drop=document.createElement('i');drop.className='oil-drop';drop.style.left=x0+'px';drop.style.top=y0+'px';$('floaters').append(drop);
    const bend=(i-3)*26,move=drop.animate([{transform:'translate(-50%,-50%) scale(1.3)',opacity:1},{transform:`translate(calc(-50% + ${(x1-x0)*.45+bend}px),calc(-50% + ${(y1-y0)*.35-34}px)) scale(1.15)`,opacity:1,offset:.45},{transform:`translate(calc(-50% + ${x1-x0}px),calc(-50% + ${y1-y0}px)) scale(.55)`,opacity:.9}],{duration:520,delay:i*45,easing:'ease-in',fill:'backwards'});
    move.onfinish=()=>{drop.remove();if(i===0)pulseOil(amount);};
  }
}
function popWord(text,cls=''){const el=$('hit-word');el.textContent=text;el.classList.remove('pop','double');void el.offsetWidth;if(cls)el.classList.add(cls);el.classList.add('pop');}
function perkSummary(){return Object.entries(s.perks||{}).map(([id,level])=>`${perkInfo(PERKS.find(p=>p.id===id))?.name} Lv.${level}`).join(' · ');}
// The picture each mid-run upgrade is recognised by.
const PERK_ART={ram:'push',heavy:'perk-heavy',wide:'perk-wide',ignite:'perk-ignite',siphon:'refuel',armor:'armor',nitro:'perk-nitro',repair:'hull'};
function openChoice(ids){
  mode='choosing';clearInput();accumulator=0;sound.drive(0,false);
  $('perk-stage').textContent=UI.stageNum(s.stage);
  $('perk-list').replaceChildren(...ids.map(id=>{
    const def=perkInfo(PERKS.find(p=>p.id===id)),level=s.perks[id]||0,button=document.createElement('button');
    button.className='perk';button.dataset.perk=id;
    const art=document.createElement('img'),name=document.createElement('strong'),tag=document.createElement('small'),desc=document.createElement('span');
    art.src='assets/ui/'+PERK_ART[id]+'.png';art.alt='';art.width=72;art.height=54;
    name.textContent=def.name;tag.textContent=id==='repair'?UI.instant:`Lv.${level} → ${level+1}`;desc.textContent=def.desc;
    button.append(art,name,tag,desc);button.addEventListener('click',()=>pickPerk(id));return button;
  }));
  $('perks').hidden=false;$('perk-list').firstElementChild?.focus({preventScroll:true});
}
function pickPerk(id){
  if(mode!=='choosing'||!choosePerk(s,id))return;
  $('perks').hidden=true;mode='running';last=performance.now();accumulator=0;clearInput();sound.upgrade?.();
  notice(UI.perkEquipped(perkInfo(PERKS.find(p=>p.id===id)).name));announceZone();updateHUD();
}
function handleEvent(e){
  const now=performance.now(),strength=options.impact==='full'?1:.35;
  if(e.kind==='hit'){
    world.hit(e,options);
    // A wall broken by the car itself is the point of the fever: say so, loudly.
    if(e.by==='ram'&&TYPES[e.type].block){world.smash(e,options);sound.smash?.();buzz(30);}
    // Many cars can break in one frame: keep the sound readable.
    if(e.by==='ram'){if(now-lastRamSound>70){lastRamSound=now;sound.hit(TYPES[e.type].mass,e.x/5,strength*.85);}}
    else if(now-lastChainSound>42){lastChainSound=now;sound.step?.(Math.min(9,e.gen+1),e.fever);}
  }else if(e.kind==='cascade'){
    sound.chain?.(Math.min(8,Math.ceil(e.count/2)+1),{precision:e.count>=10,fever:s.feverRemaining>0});
  }else if(e.kind==='boom'){
    world.boom(e,options);
    if(!e.small){sound.boom?.();buzz(45);if(e.count>=3)notice(UI.tankerBlast(e.count));}
  }else if(e.kind==='crash'){
    world.crash(e,options);sound.hit(3,0,strength);sound.miss();buzz(70);
    notice(UI.crashNotice(trafficName(e.type),e.damage));floater(e,`−${e.damage}`,'hurt');hurtFlash();
  }else if(e.kind==='refuel'){
    world.refuel(e,options);sound.refuel?.();floater(e,UI.refuelFloat(e.oil));pourOil(e,e.oil);
  }else if(e.kind==='repair'){
    world.refuel(e,options);sound.refuel?.();floater(e,UI.repairFloat(e.hull));
  }else if(e.kind==='cash'){
    world.refuel(e,options);sound.upgrade?.();buzz(30);floater(e,UI.cashFloat(e.parts));
  }else if(e.kind==='spill'){
    sound.horn?.();if(options.impact==='full')popWord(UI.spillWord,'double');
  }else if(e.kind==='cargo'){
    // Each car leaving the rack gets its own pop, rising in pitch.
    world.strike(e,options);sound.pin?.(e.index+1);buzz(12);
  }else if(e.kind==='whip'){
    sound.rev?.();if(options.impact==='full')popWord(UI.whipWord,'double');
  }else if(e.kind==='roll'){
    sound.rev?.();
  }else if(e.kind==='bowl'){
    sound.horn?.();
  }else if(e.kind==='strike'){
    world.strike(e,options);if(now-lastStrikeSound>55){lastStrikeSound=now;sound.pin?.(e.count);}
    if(options.impact==='full')popWord(UI.strikeWord(e.count),'double');
  }else if(e.kind==='escort'){
    sound.rev?.();
  }else if(e.kind==='pinball'){
    sound.rev?.();
  }else if(e.kind==='bank'){
    world.strike(e,options);if(now-lastStrikeSound>40){lastStrikeSound=now;sound.bank?.();}
  }else if(e.kind==='pin_end'){
    // The run itself is the show: no caption.
  }else if(e.kind==='procession'){
    driveBanner(processionName(e.name));bannerUntil=performance.now()+1500;
  }else if(e.kind==='lesson'){
    // "Avoid" would be wrong while a fever is breaking trucks.
    if(!(LESSONS[e.name]?.tone==='bad'&&s.feverRemaining>0))lessonBanner(e.name);
    if(e.last&&!settings.tutored){settings.tutored=true;applySettings();}
  }else if(e.kind==='bowl_end'){
    // No caption here either.
  }else if(e.kind==='stage_up'){pulseOil(e.oil);}else if(e.kind==='fever_ready'){sound.feverReady?.();driveBanner(UI.boosterReadyBanner,UI.boosterReadyDetail);}
  else if(e.kind==='fever_start'){sound.feverStart?.();driveBanner(UI.boosterBanner);bannerUntil=performance.now()+1300;const g=$('game');g.classList.remove('fever-flash');void g.offsetWidth;g.classList.add('fever-flash');}
  else if(e.kind==='fever_warn'){sound.feverWarn?.();notice(UI.boosterWarn);}
  else if(e.kind==='fever_end'){sound.feverEnd?.();notice(UI.boosterEnd(e.kills));}
  else if(e.kind==='road_open'){sound.roadOpen?.();}
  else if(e.kind==='choice')openChoice(e.options);
  else if(e.kind==='end')beginEnd(e.reason);
}
function tick(now){
  requestAnimationFrame(tick);if(!world)return;
  const raw=(now-last)/1000;last=now;const dt=Math.min(Math.max(raw,0),.06);
  if(raw<.2&&mode==='running'){frames++;totalFrameMs+=raw*1000;}
  // Test readout: frames per second over the last second, the slowest frame in it, cars on screen, quality step.
  if(settings.perf&&raw>0){perf.n++;perf.t+=raw;perf.worst=Math.max(perf.worst,raw);if(perf.t>=1){const m=world.metrics();$('perf').textContent=UI.perfLine(Math.round(perf.n/perf.t),Math.round(1/perf.worst),s.targets.length+s.wrecks.length,m.qualityTier);perf.n=perf.t=perf.worst=0;}}
  input.axis=(keys.has('arrowright')||keys.has('d')?1:0)-(keys.has('arrowleft')||keys.has('a')?1:0);
  if(mode==='running'&&!held){
    accumulator+=dt;let guard=0;
    while(accumulator>=STEP&&guard++<8){step(s,STEP,input);for(const event of s.events)handleEvent(event);accumulator-=STEP;if(mode!=='running'){accumulator=0;break;}}
  }
  if(mode==='ending'){s.freeze=Math.max(0,s.freeze-dt);endDelay-=dt;if(endDelay<=0)end();}
  world.update(s,dt,options,mode!=='paused'&&!held);
  sound.drive(s.speed,mode==='running',s.feverRemaining>0?1:s.feverReady?.35:0,s.coasting&&s.clearAnnounced);
  music.want(document.hidden||mode==='paused'?null:['running','choosing','starting'].includes(mode)?'drive':'garage',s.feverRemaining>0);
  if(now>bannerUntil)$('drive-banner').classList.remove('visible');
  if(now>noticeUntil)$('notice').classList.remove('visible');
  if(reduced&&now>noticeUntil)$('hit-word').classList.remove('pop');
  if(mode==='running'&&s.oil<=s.maxOil*.25&&!s.feverRemaining&&!s.coasting&&now-lowOilAt>4500){lowOilAt=now;notice(UI.lowOil);}
  hudTime+=dt;if(hudTime>.05){hudTime=0;updateHUD();}
}
$('start').addEventListener('click',start);
$('primary').addEventListener('click',()=>mode==='paused'?resume():mode==='over'?garage():mode==='offer'?acceptRevive():undefined);
$('double').addEventListener('click',async()=>{
  if(mode!=='over'||doubled)return;doubled=true;$('double').disabled=true;
  const earned=await ads.showRewarded('double');const result=earned?await progress.double(receiptOf(s)):null;
  // The button stays as a stamp next to 출발/다시 so the doubled payout is plain to see.
  if(result?.ok){lastReward+=result.reward;$('reward-parts').textContent='+'+lastReward;$('double').classList.add('done');$('double').textContent=UI.doubleDone;$('double').removeAttribute('aria-label');sound.upgrade();buzz(30);updateGarage();}
  else{doubled=false;$('double').disabled=false;}
});
$('restart').addEventListener('click',()=>mode==='offer'?(mode='running',beginEnd(s.reason||'oil',true)):mode==='paused'?beginEnd('retired'):start());
for(const kind of Object.keys(UPGRADES))$('upgrade-'+kind).addEventListener('click',()=>openUpgrade(kind));
$('vehicle-open').addEventListener('click',async()=>{if(mode!=='garage')return;progress.refresh();$('vehicle-feedback').textContent=UI.partsBalance(progress.snapshot().parts);updateVehicles();positionDialog('vehicles');$('vehicles').showModal();await sound.unlock();});
$('vehicles-close').addEventListener('click',()=>$('vehicles').close());
$('upgrade-close').addEventListener('click',()=>$('upgrade').close());$('buy').addEventListener('click',buy);
$('pause').addEventListener('click',()=>mode==='paused'?resume():pause());
function applySettings(save=true){
  sound.setEnabled(settings.sound);
  $('set-sound').checked=settings.sound;$('set-haptic').checked=settings.haptic;if(releaseBuild){settings.allCars=false;settings.perf=false;settings.testAds=false;for(const id of ['set-all-cars','set-perf','set-test-ads','set-classic'])$(id).closest('label').hidden=true;}
  $('set-all-cars').checked=settings.allCars;$('set-perf').checked=settings.perf;$('set-test-ads').checked=settings.testAds;$('set-classic').checked=settings.classic;$('perf').hidden=!settings.perf;$('set-music').checked=settings.music;$('set-zone-cards').checked=settings.zoneCards;music.setEnabled(settings.music);
  if(save)try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{}
}
applySettings(false);
$('ad-privacy').addEventListener('click',()=>admob?.showPrivacyOptions());
$('set-sound').addEventListener('change',async e=>{settings.sound=e.target.checked;applySettings();if(settings.sound)await sound.unlock();});
$('set-music').addEventListener('change',async e=>{settings.music=e.target.checked;applySettings();if(settings.music)await sound.unlock();});
// The screen stays awake while the game is in front (the app shell also sets this natively).
let wake=null;const stayAwake=async()=>{try{if(!wake&&document.visibilityState==='visible')wake=await navigator.wakeLock?.request('screen');wake?.addEventListener('release',()=>{wake=null;});}catch{}};
document.addEventListener('visibilitychange',stayAwake);document.addEventListener('pointerdown',stayAwake,{once:true});
// Anything unexpected shows a way back in instead of a frozen picture; the save is not touched.
let crashed=false;const crash=error=>{if(crashed)return;crashed=true;console.error(error);const el=$('fatal');el.hidden=false;el.replaceChildren(UI.crashPrefix);const again=document.createElement('button');again.type='button';again.textContent=UI.reload;again.addEventListener('click',()=>location.reload());el.append(again);};
window.addEventListener('error',e=>crash(e.error||e.message));window.addEventListener('unhandledrejection',e=>crash(e.reason));
// No long-press menu, no pinch or double-tap zoom.
document.addEventListener('contextmenu',e=>e.preventDefault());
for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,e=>e.preventDefault());
// A light tap in the hand for every button; the empty touch listener is what lets iOS show the pressed state.
document.addEventListener('touchstart',()=>{},{passive:true});
document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('button,.toggle');if(b&&!b.disabled){if(b.id!=='set-haptic')buzz(10);sound.tap?.();}},{capture:true});
// The garage music needs one touch before the browser lets any sound start. After the app has been
// in the background the sound is stopped again: wake it on return, and on the next touch if that was refused.
// Leaving the app (home screen, lock, call) retires the sound context; the first touch back builds a fresh one.
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.background();});
window.addEventListener('pagehide',()=>sound.background());
for(const type of ['pointerdown','touchend'])document.addEventListener(type,()=>{if(!sound.ctx||sound.stale||sound.stalled())sound.unlock();},{capture:true});
// Switching the cards back on starts the count again, so they can be read once more.
$('set-zone-cards').addEventListener('change',e=>{settings.zoneCards=e.target.checked;if(settings.zoneCards)settings.zoneSeen={};applySettings();});
$('set-classic').addEventListener('change',e=>{settings.classic=e.target.checked;applySettings();});
$('set-test-ads').addEventListener('change',e=>{settings.testAds=e.target.checked;applySettings();});
$('set-perf').addEventListener('change',e=>{settings.perf=e.target.checked;applySettings();});
$('set-all-cars').addEventListener('change',e=>{settings.allCars=e.target.checked;applySettings();updateGarage();});
$('set-haptic').addEventListener('change',e=>{settings.haptic=e.target.checked;applySettings();buzz(40);});
const swatch=type=>type?`<img src="assets/ui/traffic-${type}.png" alt="" width="64" height="48">`:'';
// Help rows for cars with a move of their own open a short clip of it, filmed from the game (tools/render-clips.js).
const CLIPS=new Set(['bus','tanker','racer','carrier','mixer','tow','fuel','ambulance','cash']),CLIP_FRAMES=14;
let clipTimer=0;
function closeClip(){clearInterval(clipTimer);clipTimer=0;document.querySelectorAll('#guide .clip').forEach(el=>el.remove());document.querySelectorAll('#guide .playing').forEach(el=>el.classList.remove('playing'));}
function toggleClip(row){
  const open=row.classList.contains('playing');closeClip();if(open)return;
  const type=row.dataset.clip,box=document.createElement('div'),img=document.createElement('img');box.className='clip';img.alt='';img.width=312;img.height=288;box.append(img);row.after(box);row.classList.add('playing');
  // Load every frame first so the loop does not flicker.
  const frames=Array.from({length:CLIP_FRAMES},(_,i)=>{const f=new Image();f.src=`assets/clips/${type}-${String(i).padStart(2,'0')}.jpg`;return f;});
  let i=0;img.src=frames[0].src;clipTimer=setInterval(()=>{i=(i+1)%(CLIP_FRAMES+5);img.src=frames[Math.min(i,CLIP_FRAMES-1)].src;},120);
  box.scrollIntoView({block:'nearest',behavior:'smooth'});
}
$('guide').innerHTML=guideData().map(group=>`<section class="guide-group ${group.tone}"><h3>${group.title}</h3><dl>${group.rows.map(row=>`<div class="${row.type?'pictured':''}${CLIPS.has(row.type)?' has-clip':''}"${CLIPS.has(row.type)?` data-clip="${row.type}" role="button" tabindex="0"`:''}>${swatch(row.type)}<dt>${row.name}</dt><dd>${row.text}</dd></div>`).join('')}</dl></section>`).join('');
$('guide').addEventListener('click',e=>{const row=e.target.closest('.has-clip');if(row)toggleClip(row);});
$('guide').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const row=e.target.closest('.has-clip');if(row){e.preventDefault();toggleClip(row);}});
$('help').addEventListener('close',closeClip);
$('tutorial-again').addEventListener('click',()=>{if(mode!=='garage')return;settings.tutored=false;applySettings();$('help').close();start();});
for(const id of ['settings','help','upgrades']){
  $(id+'-open').addEventListener('click',()=>{if(mode!=='garage')return;if(id==='upgrades'){progress.refresh();updateGarage();}positionDialog(id);$(id).showModal();});
  $(id+'-close').addEventListener('click',()=>$(id).close());
}
document.addEventListener('keydown',e=>{
  if($('upgrade').open||$('upgrades').open||$('vehicles').open||$('settings').open||$('help').open)return;const key=e.key.toLowerCase();
  if(['arrowleft','arrowright','a','d'].includes(key)&&mode==='running'){e.preventDefault();keys.add(key);input.targetX=null;lastInput=performance.now();}
  if(mode==='choosing'&&['1','2','3'].includes(key)){e.preventDefault();const id=s.choice?.options[Number(key)-1];if(id)pickPerk(id);return;}
  if((key==='p'||key==='escape')&&!e.repeat){e.preventDefault();if(mode==='running')pause();else if(mode==='paused')resume();}
});
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{clearInput();pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();pause();}});
const surface=$('view');
surface.addEventListener('pointerdown',e=>{if(mode!=='running')return;e.preventDefault();surface.setPointerCapture(e.pointerId);drag={id:e.pointerId,start:e.clientX,car:s.x};input.targetX=s.x;lastInput=performance.now();});
surface.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;input.targetX=clamp(drag.car+(e.clientX-drag.start)/surface.clientWidth*12,-4.5,4.5);});
const release=e=>{if(drag&&drag.id===e.pointerId){drag=null;input.targetX=null;}};
surface.addEventListener('pointerup',release);surface.addEventListener('pointercancel',release);surface.addEventListener('lostpointercapture',release);
garage();if(world){last=performance.now();requestAnimationFrame(tick);}
// The loading cover lifts once the garage has drawn (or at once when 3D could not start).
{const boot=$('boot'),lift=()=>{boot?.classList.add('done');setTimeout(()=>boot?.remove(),450);};if(world)requestAnimationFrame(()=>requestAnimationFrame(lift));else lift();}
// Explicit test-only hook: real keyboard/touch tests still exercise the public input path.
if(new URLSearchParams(location.search).has('test'))window.__wreck={
  // Freeze once `test(snapshot)` holds and `after` more seconds of game time have passed; hold(false) lets go.
  holdWhen:(test,after=0)=>new Promise(done=>{const check=new Function('s','return '+test);let at=null;const look=()=>{const snap={kills:s.kills,time:s.time,wrecks:s.wrecks.length};if(at===null&&check(snap))at=s.time;if(at!==null&&s.time>=at+after){held=true;done(snap);}else requestAnimationFrame(look);};look();}),
  hold:on=>{held=!!on;last=performance.now();},
  // Overwrite run fields (oil, hull, stage...) after a scenario, e.g. for screenshots with ordinary values.
  patch:fields=>{Object.assign(s,fields);updateHUD();},
  audio:()=>({state:sound.ctx?.state??null,generation:sound.generation,stale:sound.stale,ready:sound.ready,music:music.track,musicOnNew:!!music.out&&music.gen===sound.generation}),
  snapshot:()=>({mode,tutored:settings.tutored,lesson:$('drive-banner').classList.contains('lesson')&&$('drive-banner').classList.contains('visible')?$('drive-banner').querySelector('strong')?.textContent:null,scripted:s.script.length,sound:sound.enabled,haptic:settings.haptic,status:s.status,score:s.score,oil:s.oil,hull:s.hull,maxOil:s.maxOil,maxHull:s.maxHull,chainLimit:s.chainLimit,rewardBonus:s.rewardBonus,combo:s.combo,bestCombo:s.bestCombo,kills:s.kills,crashes:s.crashes,booms:s.booms,refuels:s.refuels,bowls:s.bowls,pinballs:s.pinballs,processions:s.processions,smashes:s.smashes,ramVisible:world?.plow.visible,playerScale:world?.player.scale.y,bestCascade:s.bestCascade,stage:s.stage,perks:{...s.perks},choice:s.choice?{...s.choice}:null,charge:s.charge,feverReady:s.feverReady,feverRemaining:s.feverRemaining,feverCount:s.feverCount,feverKills:s.feverKills,coasting:s.coasting,clearAnnounced:s.clearAnnounced,coastRemaining:s.coastRemaining,speed:s.speed,distance:s.distance,x:s.x,time:s.time,elapsed:s.elapsed,targets:s.targets.map(t=>({...t})),wrecks:s.wrecks.map(w=>({id:w.id,type:w.type,x:w.x,z:w.z,lethal:w.lethal,gen:w.gen,bowlTime:w.bowlTime,pinTime:w.pinTime,strikes:w.strikes})),freeze:s.freeze,options:{...options},audioReady:sound.ready,input:{...input},profile:progress.snapshot(),saveWarning:progress.warning,lastInput,avgFrameMs:frames?totalFrameMs/frames:0,...world?.metrics()}),
  // Fixed situations for checks. Traffic generation is off unless stated.
  scenario:(kind)=>{if(!['running','choosing'].includes(mode))throw Error('start first');world.reset();clearCues();mode='running';$('floaters').replaceChildren();$('hit-word').classList.remove('pop','double');s=createRun(71,{...runCaps(),zones:1});s.id=crypto.randomUUID();settlement=null;s.spawning=false;s.speed=36;
    const row=(z,types)=>types.forEach((type,i)=>{if(type)addTarget(s,type,LANES[i],z);});
    if(kind==='hit')addTarget(s,'compact',0,1.9);
    if(kind==='fatal'){s.hull=10;addTarget(s,'truck',0,.4);}
    if(kind==='fatal-rich'){s.kills=70;s.hull=10;addTarget(s,'truck',0,.4);}
    if(kind==='truck')addTarget(s,'truck',0,.4);
    if(kind==='reward'){s.kills=595;s.elapsed=28.5;s.oil=.01;}
    if(kind==='earned')s.kills=70;
    if(kind==='domino')for(let i=0;i<5;i++)addTarget(s,'compact',0,1.9-i*ROW_GAP);
    if(kind==='jam')for(let i=0;i<7;i++)row(-8-i*ROW_GAP,['compact',i%3===1?'van':'compact','compact']);
    if(kind==='boom'){for(let i=0;i<5;i++)row(-6-i*ROW_GAP,i===2?['compact','tanker','compact']:['compact',i===3?null:'compact','compact']);}
    if(kind==='fever'){s.charge=100;s.feverReady=true;row(-4,['truck','compact','truck']);for(let i=1;i<7;i++)row(-4-i*ROW_GAP,i===3?['compact','truck','compact']:['compact','compact','compact']);}
    if(kind==='choice'){s.coasting=true;s.clearAnnounced=true;s.coastRemaining=.25;}
    if(kind==='low-oil')s.oil=s.maxOil*.2;
    if(kind==='fuel'){s.oil=40;addTarget(s,'fuel',0,1.9);}
    if(kind==='patrol'){const car=addTarget(s,'patrol',0,-30);car.weave={amp:3.2,rate:2.2,phase:0};}
    if(kind==='patrol-hit')addTarget(s,'patrol',0,.4);
    if(kind==='bus'){addTarget(s,'bus',0,-2);for(let i=1;i<16;i++){addTarget(s,i===4?'truck':'compact',0,-2-3.5-i*ROW_GAP);if(i%2)addTarget(s,'compact',i%4===1?-3.2:3.2,-2-3.5-i*ROW_GAP);}}
    if(kind==='racer'){addTarget(s,'racer',0,-2);for(let i=1;i<10;i++)row(-2-i*ROW_GAP,i===5?['compact','compact','truck']:['compact','compact','compact']);}
    if(kind==='procession'){s.spawning=true;s.stage=2;s.rowAt=s.distance;s.blockRows=0;s.eventIn=1;s.maxOil=s.oil=s.maxHull=s.hull=1000;}
    if(kind==='gallery')['compact','van','fuel','patrol','tanker','bus','truck','racer'].forEach((type,i)=>addTarget(s,type,[-3.2,0,3.2][i%3],-14-Math.floor(i/3)*9-(i%3)*1.5));
    if(['heat','heat-warm','heat-hot'].includes(kind)){s.combo=kind==='heat-warm'?8:kind==='heat-hot'?20:40;s.comboTimer=60;s.bestCombo=s.combo;}
    // A stretch of road with its own cars lined up: `zone-industry` and so on.
    if(kind.startsWith('zone-')){const i=ZONES.findIndex(z=>z.id===kind.slice(5));s.zone=i;s.zones=5;world.setZone(ZONES[i].id);s.maxOil=s.oil=s.maxHull=s.hull=1000;
      ZONES[i].stars.forEach((type,n)=>addTarget(s,type,[-3.2,3.2][n],-16-n*6));for(let r=0;r<5;r++)addTarget(s,'compact',0,-12-r*7);if(kind.endsWith('!')){s.x=-3.2;}}
    if(kind==='whip'){s.zone=3;world.setZone('works');addTarget(s,'tow',0,-10);for(let r=0;r<7;r++)for(const x of [-3.2,3.2])addTarget(s,'compact',x,-8-r*5.4);}
    // One car of a kind in front of the player with traffic around it: what the help clips are filmed from.
    if(kind.startsWith('demo-')){const type=kind.slice(5),zone=ZONES.findIndex(z=>z.stars.includes(type));s.zones=5;s.zone=Math.max(0,zone);world.setZone(ZONES[s.zone].id);s.maxOil=s.oil=1000;s.maxHull=1000;s.hull=600;
      const long=TYPES[type].length>5;addTarget(s,type,0,-20);for(let r=0;r<7;r++)for(const x of LANES){const z=-18-r*5.6;if(x===0&&z>-20-TYPES[type].length-(long?2:0))continue;addTarget(s,r===4&&x!==0&&['tow','mixer','bus'].includes(type)?'truck':'compact',x,z);}}
    if(kind==='spill'){s.zone=2;world.setZone('highway');addTarget(s,'carrier',0,-10);for(let r=0;r<6;r++)for(const x of LANES)addTarget(s,'compact',x,-24-r*6);}
    if(kind==='traffic'){s.spawning=true;s.maxOil=s.oil=s.maxHull=s.hull=1000;}
    accumulator=0;
  },
  pick:id=>pickPerk(id),
  settleAgain:()=>progress.reward(receiptOf(s))
};
