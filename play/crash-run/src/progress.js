// Trial economy. No upgrade changes traffic, damage per hit, or miss cost.
import {UPGRADES, vehicleById, runStats} from './catalog.js';

export const SAVE_KEY = 'wreck-run.progress.v1';
export const COSTS = Object.freeze([40, 60, 90, 130, 180, 240, 310, 390, 480, 580, 700, 840]);
export const MAX_LEVEL = COSTS.length;
const LEGACY_MAX = 8;   // the most a v1 save could hold
const LATER = Object.freeze([100, 180, 300, 450, 650, 900, 1200, 1550]);
export const capacity = level => 100 + level * 10;
const UPGRADE_COSTS = Object.freeze({oil:COSTS,hull:COSTS,
  push:Object.freeze([60,120,220,360,540]),recovery:Object.freeze([60,110,180,270,380,510,660,830]),
  fever:LATER,charge:LATER,armor:LATER,refuel:Object.freeze(LATER.slice(0,6))});
// Upgrades added after the first v2 saves: a save without them reads as level 0.
const ADDED=Object.freeze({fever:0,charge:0,refuel:0,armor:0});
const isInt = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const clone = p => ({...p, levels:{...p.levels}, unlockedCars:[...p.unlockedCars], settled:[...p.settled]});
export function freshProfile() {
  return {version:2,parts:0,levels:{oil:0,hull:0,push:0,recovery:0,...ADDED},selectedCar:'starter',
    unlockedCars:['starter'],bestScore:0,bestTime:0,settled:[]};
}
function validCommon(p) {
  return p && isInt(p.parts,1e9) && isInt(p.bestScore,1e9)
    && Number.isFinite(p.bestTime) && p.bestTime>=0 && p.bestTime<=86400
    && Array.isArray(p.settled) && p.settled.length<=64
    && Array.from(p.settled).every(id=>typeof id==='string' && id.length>0 && id.length<=100);
}
function validLegacy(p) {
  return validCommon(p) && p.version===1 && isInt(p.levels?.oil,LEGACY_MAX) && isInt(p.levels?.hull,LEGACY_MAX);
}
export function validProfile(p) {
  return Boolean(validCommon(p) && p.version===2
    && Object.keys(UPGRADES).every(kind=>isInt(p.levels?.[kind],UPGRADES[kind].maxLevel))
    && Array.isArray(p.unlockedCars) && p.unlockedCars.includes('starter')
    && Array.from(p.unlockedCars).every(id=>Boolean(vehicleById(id)))
    && new Set(p.unlockedCars).size===p.unlockedCars.length
    && Boolean(vehicleById(p.selectedCar)) && p.unlockedCars.includes(p.selectedCar));
}
// A save written by another version may name a car this version does not have, or hold an upgrade
// level past this version's maximum. Keep everything else: drop the unknown cars (falling back to the
// starter car) and cap the levels, instead of refusing the whole save.
function settle2(p) {
  if(Array.isArray(p.unlockedCars)&&p.unlockedCars.every(id=>typeof id==='string')){
    const cars=[...new Set(p.unlockedCars.filter(id=>vehicleById(id)))];if(!cars.includes('starter'))cars.unshift('starter');
    p={...p,unlockedCars:cars,selectedCar:cars.includes(p.selectedCar)?p.selectedCar:'starter'};
  }
  const levels={...p.levels};for(const [kind,{maxLevel}] of Object.entries(UPGRADES))if(Number.isInteger(levels[kind])&&levels[kind]>maxLevel)levels[kind]=maxLevel;
  return {...p,levels};
}
function readProfile(p) {
  if(p?.version===2&&p.levels&&typeof p.levels==='object'&&!Array.isArray(p.levels))p=settle2({...p,levels:{...ADDED,...p.levels}});
  if(validProfile(p))return clone(p);
  if(!validLegacy(p))throw Error('invalid');
  return {...freshProfile(),parts:p.parts,levels:{oil:p.levels.oil,hull:p.levels.hull,push:0,recovery:0,...ADDED},
    bestScore:p.bestScore,bestTime:p.bestTime,settled:[...p.settled]};
}
export function quote(profile, kind) {
  if(!Object.hasOwn(UPGRADES,kind))return null;
  const {maxLevel,unit}=UPGRADES[kind],level=profile.levels[kind],cost=UPGRADE_COSTS[kind][level]??null;
  const {step}=UPGRADES[kind],stats=runStats(profile),round=v=>Math.round(v*10)/10;
  // Tank, hull, push and recovery show the selected car's total; the rest show what the upgrade adds.
  const total={oil:stats.oil,hull:stats.hull,push:stats.chainLimit,recovery:stats.rewardBonus}[kind],current=total??round(level*step);
  return {kind,level,current,next:level<maxLevel?round(current+step):null,
    cost,capped:cost===null,affordable:cost!==null && profile.parts>=cost,maxLevel,unit};
}
export function upgrade(profile, kind) {
  const q=quote(profile,kind);
  if(!q || q.capped || !q.affordable) return {ok:false, reason:!q?'invalid':q.capped?'max':'funds', profile};
  const next=clone(profile);next.parts-=q.cost;next.levels[kind]++;
  return {ok:true,profile:next,cost:q.cost,current:q.current,next:q.next};
}
export function carQuote(profile, id) {
  const car=vehicleById(id);
  if(!car)return null;
  const owned=profile.unlockedCars.includes(id);
  return {car,owned,selected:profile.selectedCar===id,affordable:!owned && profile.parts>=car.cost,cost:car.cost};
}
export function purchaseCar(profile, id) {
  const q=carQuote(profile,id);
  if(!q || q.owned || !q.affordable)return {ok:false,reason:!q?'invalid':q.owned?'owned':'funds',profile};
  const next=clone(profile);next.parts-=q.cost;next.unlockedCars.push(id);next.selectedCar=id;
  return {ok:true,profile:next,cost:q.cost};
}
export function selectCar(profile, id) {
  const q=carQuote(profile,id);
  if(!q || !q.owned)return {ok:false,reason:!q?'invalid':'unowned',profile};
  const next=clone(profile);next.selectedCar=id;
  return {ok:true,profile:next};
}
// Cars wrecked per part, before the recovery bonus. A run's receipt carries the
// count in `score` (the field name is kept for old saves). Was points/200 until
// v0.10: a few runs were paying for every car.
export const SCORE_PER_PART=7;
export function settle(profile, run) {
  // `extra`: parts picked up on the road (cash vans), on top of the count.
  const bonus=run.rewardBonus===undefined?0:run.rewardBonus,extra=run.extra===undefined?0:run.extra;
  if(run.status!=='over' || typeof run.id!=='string' || !run.id || run.id.length>100
    || !isInt(run.score,1e9) || !Number.isFinite(run.elapsed) || run.elapsed<0 || run.elapsed>86400 || !isInt(bonus,150) || !isInt(extra,500))
    return {ok:false,reason:'unfinished',profile,reward:0};
  if(profile.settled.includes(run.id))return {ok:false,reason:'duplicate',profile,reward:0};
  const next=clone(profile),reward=Math.floor(run.score*(100+bonus)/(100*SCORE_PER_PART))+extra;
  next.parts=Math.min(1e9,next.parts+reward);next.bestScore=Math.max(next.bestScore,run.score);
  next.bestTime=Math.max(next.bestTime,run.elapsed);next.settled=[...next.settled,run.id].slice(-64);
  return {ok:true,profile:next,reward};
}

// Doubling a run's parts (rewarded ad): pays the same amount once more, only for a
// run already settled, and only once.
export function double(profile, run) {
  const bonus=run.rewardBonus===undefined?0:run.rewardBonus,extra=run.extra===undefined?0:run.extra,mark=run.id+':x2';
  if(typeof run.id!=='string' || !isInt(run.score,1e9) || !isInt(bonus,150) || !isInt(extra,500) || !profile.settled.includes(run.id))return {ok:false,reason:'unsettled',profile,reward:0};
  if(profile.settled.includes(mark))return {ok:false,reason:'duplicate',profile,reward:0};
  const next=clone(profile),reward=Math.floor(run.score*(100+bonus)/(100*SCORE_PER_PART))+extra;
  next.parts=Math.min(1e9,next.parts+reward);next.settled=[...next.settled,mark].slice(-64);
  return {ok:true,profile:next,reward};
}

export class Progress {
  constructor(getStorage, locks=null) {
    this.profile=freshProfile();this.storage=null;this.writable=true;this.warning='';this.locks=locks;
    this.queue=Promise.resolve();this.onchange=()=>{};
    try{this.storage=getStorage();if(!this.storage)throw Error('unavailable');this.refresh();}
    catch{this.block('이 브라우저에서는 저장할 수 없어요. 이번 탭에서만 진행이 유지됩니다.');}
  }
  block(message){this.writable=false;this.warning=message;}
  refresh(){
    if(!this.writable||!this.storage)return this.snapshot();
    try{
      const raw=this.storage.getItem(SAVE_KEY);
      if(raw===null){this.profile=freshProfile();return this.snapshot();}
      this.profile=readProfile(JSON.parse(raw));
    }catch{this.block('저장한 기록을 읽지 못했어요. 원본은 보존하고 이번 탭에서만 진행합니다.');}
    return this.snapshot();
  }
  snapshot(){return clone(this.profile);}
  transact(operation){
    const perform=()=>{
      this.refresh();const result=operation(this.snapshot());
      if(result.ok){
        this.profile=clone(result.profile);
        if(this.writable)try{this.storage.setItem(SAVE_KEY,JSON.stringify(this.profile));}
        catch{this.block('저장 공간을 사용할 수 없어요. 이번 탭에서만 진행이 유지됩니다.');}
      }
      this.onchange();return {...result,saved:this.writable};
    };
    const execute=async()=>{
      if(!this.locks?.request)return perform();
      let applied=false;
      try{return await this.locks.request(SAVE_KEY,()=>{applied=true;return perform();});}
      catch(error){if(applied)throw error;return perform();}
    };
    const task=this.queue.then(execute,execute);this.queue=task.catch(()=>{});return task;
  }
  buy(kind){return this.transact(p=>upgrade(p,kind));}
  buyCar(id){return this.transact(p=>purchaseCar(p,id));}
  selectCar(id){return this.transact(p=>selectCar(p,id));}
  double(run){const receipt=Object.freeze({id:run.id,status:run.status,score:run.score,elapsed:run.elapsed,rewardBonus:run.rewardBonus,extra:run.extra});return this.transact(p=>double(p,receipt));}
  reward(run){const receipt=Object.freeze({id:run.id,status:run.status,score:run.score,elapsed:run.elapsed,rewardBonus:run.rewardBonus,extra:run.extra});return this.transact(p=>settle(p,receipt));}
}
