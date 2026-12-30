import {Rng} from './rng.ts';
import {FIELDS, pathForMap, sitesForMap, type Point} from './fields.ts';
export {pathForMap, sitesForMap};

export const WAVE_COUNT = 10, SITE_COUNT = 8;
export const ROLES = ['rapid','splash','slow','spark'] as const;
export const KINDS = ['bug','beetle','moth','grub','queen','snail'] as const;
export type TowerRole = typeof ROLES[number];
export type EnemyKind = typeof KINDS[number];
export type Focus = 'first'|'strong'|'last';
export type Mastery = 'power'|'craft';
export type Tier = 0|1|2;
export const TOWERS = {
  rapid: {name:'Acorn Sling', cost:50, range:2.85, damage:6, cooldownMs:340, detail:'Quick single shots for open stretches.', craft:'Longbow', skill:'Extra reach and armor piercing.'},
  splash: {name:'Cherry Mortar', cost:80, range:2.15, damage:16, cooldownMs:900, detail:'Explodes in a crowd. Ideal at bends.', craft:'Big Boom', skill:'A much wider blast at full damage.'},
  slow: {name:'Frostbell', cost:60, range:2.45, damage:4, cooldownMs:470, detail:'Chills a target. Brittle shells lose armor.', craft:'Deep Winter', skill:'Chill a whole group on impact.'},
  spark: {name:'Spark Coil', cost:95, range:2.02, damage:10, cooldownMs:670, detail:'Jumps to a neighbor and ignores armor.', craft:'Arc Light', skill:'Chain to three more nearby pests.'},
};
export const ENEMIES = {
  bug:{name:'Ladybird',hp:17,speed:1.02,bounty:2,leak:1,armor:0,detail:'A small pest with a talent for traveling in packs.'},
  beetle:{name:'Ironhorn',hp:55,speed:.76,bounty:4,leak:2,armor:3,detail:'Its shell blocks light hits. Chill it or use a Spark Coil.'},
  moth:{name:'Sun moth',hp:15,speed:1.68,bounty:3,leak:1,armor:0,detail:'Fast enough to slip through a slow battery.'},
  grub:{name:'Peapod',hp:34,speed:.84,bounty:3,leak:2,armor:0,detail:'Two little ladybirds tumble out when the pod pops.'},
  queen:{name:'Queen Violet',hp:290,speed:.61,bounty:16,leak:8,armor:3,detail:'Resists cold and takes eight berries if she gets through.'},
  snail:{name:'Tangerine',hp:81,speed:.63,bounty:5,leak:3,armor:2,detail:'Mends a little shell as it slides along. Concentrate fire.'},
};
export interface TowerInstance {
  site:number; role:TowerRole; level:1|2|3; cooldownMs:number;
  mastery?:Mastery; focus?:Focus; hits?:number;
}
export interface Enemy extends Point {
  id:number; kind:EnemyKind; hp:number; maxHp?:number; speed:number; slowMs:number; waypointIndex:number;
}
export interface Projectile extends Point {
  towerSite:number; targetId:number; damage:number; splash:boolean; slow:boolean;
  spark?:boolean; craft?:boolean;
}
export interface Leaf extends Point {life:number}
export type Gift = 'spring'|'seeds'|'fruit';
export interface GardenSnapshot {
  mapId:number; wave:number; waveActive:boolean; coins:number; health:number;
  towers:TowerInstance[]; enemies:Enemy[]; projectiles:Projectile[]; pending:EnemyKind[];
  spawnMs:number; speed:1|2; rngState:number;
  tier?:Tier; score?:number; kills?:number; charge?:number; nextId?:number;
  freezeMs?:number; remainder?:number; waveHealth?:number; wavesClean?:number;
  endless?:boolean; used?:number; spring?:number; lastGift?:number; leaf?:Leaf|null; gathered?:number;
}
export interface Effect extends Point {
  type:'hit'|'pop'|'leak'|'bolt'|'boom'|'chill'|'shot'|'summon'|'sun'|'rain';
  value?:number; target?:Point; role?:TowerRole;
}
const dist = (a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export const towerRange=(t:TowerInstance)=>TOWERS[t.role].range+(t.level-1)*.23+
  (t.mastery==='craft'&&t.role==='rapid'?1.08:0);
export const towerDamage=(t:TowerInstance)=>Math.round(TOWERS[t.role].damage*
  (t.level===1?1:t.level===2?1.42:t.mastery==='craft'?1.76:2.42));
const stepMs=20;
const waves=[
  'bbbbbbbb','bbmbbmbmbm','bBbbmbBbbmB','gbbgmgbbbgmm','bBbmgbQbbmBbgm',
  'ssmgbBsbmmgsbbBm','mmmggbmmmbsmbgmmmsBm','BgBsBgBmbgsgBbbBsmg',
  'sBmmmgBsmmgBsBgmsbgBmb','sbgBmQgsBmbgmsBBsmmggmBB'
];
const symbols:Record<string,EnemyKind>={b:'bug',m:'moth',B:'beetle',g:'grub',Q:'queen',s:'snail'};
export function roster(map:number,wave:number):EnemyKind[] {
  const n=Math.min(10,Math.max(1,wave));
  let plan=waves[n-1];
  if (map===1 && wave>1) plan+='mm';
  if (map===2 && wave>=3) plan+='B';
  if (map===3 && wave>=4) plan+='g';
  if (map===4 && wave>2) plan+='ms';
  if (map===5) plan=wave===1?'mbbbmbbbbb':(wave>4?'Bsm':'bm')+plan+'mb';
  if (wave>10) plan+=('BgmQsmB').slice(0,Math.min(7,wave-10));
  return Array.from(plan,a=>symbols[a]);
}

export class GardenDefenseSession {
  readonly rng:Rng;
  mapId=0;
  tier:Tier=1;
  wave=0;
  waveActive=false;
  coins=115;
  health=20;
  waveHealth=20;
  wavesClean=0;
  charge=65;
  spring=0;
  lastGift=0;
  leaf:Leaf|null=null;
  gathered=0;
  used=0;
  score=0;
  kills=0;
  freezeMs=0;
  endless=false;
  towers:TowerInstance[]=[];
  enemies:Enemy[]=[];
  projectiles:Projectile[]=[];
  pending:EnemyKind[]=[];
  spawnMs=0;
  speed:1|2=1;
  selectedSite:number|null=null;
  buildMenuOpen=false;
  won=false;
  lost=false;
  private nextId=1;
  private remainder=0;
  onEffect?:(event:Effect)=>void;
  constructor(seed:string|number='garden-defense',mapId=0,snapshot?:GardenSnapshot,tier:Tier=1){
    if(!Number.isInteger(mapId)||!FIELDS[mapId]||![0,1,2].includes(tier))throw new SaveError('invalid garden');
    this.rng=new Rng(seed);
    this.mapId=mapId;
    this.tier=tier;
    this.coins=tier===0?170:115;
    if(snapshot)this.applySnapshot(snapshot);
  }
  setSpeed(speed:1|2){this.speed=speed}
  openBuildMenu(site:number|null){this.selectedSite=site;this.buildMenuOpen=site!==null}
  get complete(){return this.won||this.lost}
  get remaining(){return this.pending.length+this.enemies.length}
  get stars(){return this.won?1+Number(this.health>=14)+Number(this.wavesClean===WAVE_COUNT):0}
  get reward(){return 21+this.wave*2+(this.health===this.waveHealth?6:0)}
  get interval(){return this.wave<=1?1100:Math.max(450,940-this.wave*42)}
  get nextWave(){return roster(this.mapId,this.wave+1)}
  get boss(){return this.wave%5===0 && this.wave>0}
  buildTower(site:number,role:TowerRole):boolean{
    if(this.complete || !integer(site,0,SITE_COUNT-1)||!ROLES.includes(role)||
        this.towers.some(t=>t.site===site)||this.coins<TOWERS[role].cost)return false;
    this.coins-=TOWERS[role].cost;
    this.towers.push({site,role,level:1,cooldownMs:0,focus:'first',hits:0});
    this.buildMenuOpen=false;
    return true;
  }
  upgradeTower(site:number,mastery:Mastery='power'):boolean{
    const t=this.towers.find(t=>t.site===site);
    if(this.complete||!t||t.level>=3||this.coins<25*t.level||!['power','craft'].includes(mastery))return false;
    this.coins-=25*t.level;
    t.level=t.level===1?2:3;
    if(t.level===3)t.mastery=mastery;
    return true;
  }
  refundFor(site:number){
    const t=this.towers.find(t=>t.site===site);
    if(!t)return 0;
    return Math.floor((TOWERS[t.role].cost+25*t.level*(t.level-1)/2)/2);
  }
  sellTower(site:number){
    if(this.complete||!this.towers.some(t=>t.site===site))return false;
    this.coins+=this.refundFor(site);
    this.towers=this.towers.filter(t=>t.site!==site);
    this.projectiles=this.projectiles.filter(p=>p.towerSite!==site);
    return true;
  }
  get giftReady(){return !this.complete&&!this.waveActive&&[3,7].includes(this.wave)&&this.lastGift!==this.wave}
  gift(kind:Gift){
    if(!this.giftReady||!['spring','seeds','fruit'].includes(kind))return false;
    if(kind==='spring')this.spring++;
    if(kind==='seeds')this.coins+=35;
    if(kind==='fruit'){
      if(this.health>=20)return false;
      this.health=Math.min(20,this.health+4);
    }
    this.lastGift=this.wave;
    return true;
  }
  gather(){
    if(!this.leaf||!this.waveActive)return false;
    this.charge=Math.min(100,this.charge+8);
    this.score+=100;
    this.gathered++;
    this.leaf=null;
    return true;
  }
  startWave(){
    if(this.waveActive||this.complete||this.wave>=999||(!this.endless&&this.wave>=WAVE_COUNT))return false;
    this.pending=this.nextWave;
    this.wave++;
    this.spawnMs=this.remainder=0;
    this.waveHealth=this.health;
    this.waveActive=true;
    this.charge=Math.min(100,this.charge+15);
    return true;
  }
  continueEndless(){
    if(!this.won||this.endless||this.lost)return false;
    this.endless=true; this.won=false;
    return true;
  }
  cast(spell:'rain'|'sun'){
    if(!this.waveActive||this.complete||this.charge<100||!this.enemies.length||this.freezeMs>0||!['rain','sun'].includes(spell))return false;
    this.charge=0;
    this.used++;
    this.onEffect?.({type:spell,x:5,y:3.5});
    if(spell==='rain')this.freezeMs=2700;
    else {
      for(const e of this.enemies)e.hp-=Math.ceil((e.maxHp??e.hp)*(e.kind==='queen'?.09:.36));
      this.cleanUp();
      this.resolveWave();
    }
    return true;
  }
  advance(deltaMs:number){
    if(!this.waveActive||this.complete||!Number.isFinite(deltaMs))return;
    this.remainder+=Math.max(0,Math.min(deltaMs,500))*this.speed;
    while(this.waveActive && this.remainder>=stepMs){
      this.remainder-=stepMs;
      this.tick();
    }
  }
  private spawn(kind:EnemyKind,parent?:Enemy){
    const spec=ENEMIES[kind], origin=parent??pathForMap(this.mapId)[0];
    const progression=1+.137*(this.wave-1)+.041*(this.wave-1)**2;
    const scale=progression*([1,1.04,.98,1.22,1.17,1.34][this.mapId])*[.65,.91,1.18][this.tier];
    const hp=Math.max(1,Math.round(spec.hp*scale*(parent?.kind==='grub'?.52:1)));
    const speed=spec.speed*(this.mapId===1&&kind==='moth'?1.18:this.mapId===4?1.14:1)*
      (1+this.rng.int(9)*.01)*(parent?.kind==='grub'?1+this.rng.int(5)*.085:1);
    const e={kind,id:this.nextId++,hp,maxHp:hp,speed,slowMs:0,waypointIndex:parent?.waypointIndex??0,x:origin.x,y:origin.y};
    this.enemies.push(e);
    if(parent)this.onEffect?.({type:'summon',x:e.x,y:e.y});
  }
  private tick(){
    if(this.leaf&&(this.leaf.life-=stepMs)<=0)this.leaf=null;
    if(this.pending.length)this.spawnMs+=stepMs;
    if(this.spawnMs>=this.interval && this.pending.length){
      this.spawnMs-=this.interval;
      this.spawn(this.pending.shift()!);
    }
    if(!this.pending.length)this.spawnMs=0;
    const path=pathForMap(this.mapId);
    for(const e of this.enemies){
      const slow=e.slowMs>0 ? (e.kind==='queen'?.78:.51) : 1;
      let travel=this.freezeMs?0:e.speed*slow*stepMs/1000;
      while(travel>0&&e.waypointIndex<path.length-1){
        const to=path[e.waypointIndex+1],d=dist(e,to);
        if(d<=travel){
          e.x=to.x;e.y=to.y;e.waypointIndex++;travel-=d;
        }else{
          e.x+=(to.x-e.x)*travel/d;
          e.y+=(to.y-e.y)*travel/d;
          break;
        }
      }
      if(e.kind==='snail'&&!e.slowMs&&!this.freezeMs&&e.maxHp)e.hp=Math.min(e.maxHp,e.hp+e.maxHp*.012*stepMs/1000);
      e.slowMs=Math.max(0,e.slowMs-stepMs);
    }
    const sites=sitesForMap(this.mapId);
    for(const tower of this.towers){
      tower.cooldownMs=Math.max(0,tower.cooldownMs-stepMs);
      if(tower.cooldownMs)continue;
      const site=sites[tower.site],range=towerRange(tower);
      let target:Enemy|undefined, best=-Infinity;
      for(const e of this.enemies){
        if(dist(e,site)>range)continue;
        const progress=e.waypointIndex+(path[e.waypointIndex+1]?dist(path[e.waypointIndex],e)/dist(path[e.waypointIndex],path[e.waypointIndex+1]):1);
        let rank=tower.focus==='strong'?e.hp:tower.focus==='last'?-progress:progress;
        if(tower.role==='slow'&&e.slowMs>380)rank-=1000;
        if(rank>best){target=e;best=rank}
      }
      if(!target)continue;
      tower.cooldownMs=TOWERS[tower.role].cooldownMs*(1-this.spring*.09);
      this.projectiles.push({...site,towerSite:tower.site,targetId:target.id,damage:towerDamage(tower),
        splash:tower.role==='splash',slow:tower.role==='slow',spark:tower.role==='spark',craft:tower.mastery==='craft'});
      this.onEffect?.({type:'shot',...site,role:tower.role,target:{x:target.x,y:target.y}});
    }
    const live:Projectile[]=[];
    for(const p of this.projectiles){
      const t=this.enemies.find(e=>e.id===p.targetId);
      if(!t)continue;
      const len=dist(p,t),travel=(p.spark?170:p.splash?6.4:7.6)*stepMs/1000;
      if(len<=travel){
        this.impact(p,t);
        this.cleanUp();
      }else{
        p.x+=(t.x-p.x)*travel/len;p.y+=(t.y-p.y)*travel/len;
        live.push(p);
      }
    }
    this.projectiles=live.filter(p=>this.enemies.some(e=>e.id===p.targetId));
    this.enemies=this.enemies.filter(e=>{
      if(e.waypointIndex<path.length-1)return true;
      const loss=ENEMIES[e.kind].leak;
      this.health=Math.max(0,this.health-loss);
      this.onEffect?.({type:'leak',value:loss,x:e.x,y:e.y});
      return false;
    });
    this.freezeMs=Math.max(0,this.freezeMs-stepMs);
    this.resolveWave();
  }
  private impact(p:Projectile,t:Enemy){
    const tower=this.towers.find(t=>t.site===p.towerSite);
    const hit=(e:Enemy,amount:number)=>{
      const shell=ENEMIES[e.kind].armor+(this.mapId===2&&e.kind==='beetle'?2:0);
      const pierce=p.spark||p.slow||(!p.splash&&p.craft)||e.slowMs||this.freezeMs;
      const value=Math.max(1,Math.round(amount)-(pierce?0:shell));
      if(tower)tower.hits=(tower.hits??0)+Math.min(value,Math.ceil(e.hp));
      e.hp-=value;
      if(p.slow)e.slowMs=1550;
      this.onEffect?.({type:'hit',x:e.x,y:e.y,value});
    };
    hit(t,p.damage);
    if(p.splash||p.slow&&p.craft){
      this.onEffect?.({type:p.splash?'boom':'chill',x:t.x,y:t.y,value:p.craft?1.42:.96});
      for(const e of this.enemies)if(e!==t&&dist(t,e)<=(p.craft?1.42:.96))hit(e,p.damage*(p.craft?1:.64));
    }else if(p.spark){
      let origin=t;
      const visited=new Set([t]);
      for(let i=0;i<(p.craft?3:1);i++){
        const next=this.enemies.filter(e=>!visited.has(e)&&dist(origin,e)<1.7).sort((a,b)=>dist(origin,a)-dist(origin,b))[0];
        if(!next)break;
        this.onEffect?.({type:'bolt',x:origin.x,y:origin.y,target:{x:next.x,y:next.y}});
        hit(next,p.damage*.8);visited.add(next);origin=next;
      }
    }
  }
  private cleanUp(){
    for(let i=this.enemies.length-1;i>=0;i--){
      const e=this.enemies[i];
      if(e.hp>0)continue;
      this.enemies.splice(i,1);
      const value=ENEMIES[e.kind].bounty;
      this.kills++;
      if(this.kills%7===4&&!this.leaf){
        this.leaf={x:Math.max(.78,Math.min(9.3,e.x)),y:e.y,life:4100};
      }
      this.coins+=value;this.score+=value*10+this.wave;
      this.charge=Math.min(100,this.charge+3);
      this.onEffect?.({type:'pop',x:e.x,y:e.y,value});
      if(e.kind==='grub')for(let j=0;j<(this.mapId===3?3:2);j++)this.spawn('bug',e);
    }
  }
  private resolveWave(){
    if(this.remaining&&this.health>0)return;
    this.waveActive=false;
    this.freezeMs=this.remainder=this.spawnMs=0;this.leaf=null;
    this.projectiles=[];
    if(!this.health){
      this.lost=true;this.pending=[];this.enemies=[];
      return;
    }
    this.coins+=this.reward;
    if(this.waveHealth===this.health)this.wavesClean++;
    this.score+=this.reward*5+this.health*10;
    if((!this.endless&&this.wave>=WAVE_COUNT)||this.wave>=999)this.won=true;
  }
  snapshot():GardenSnapshot{
    return {
      mapId:this.mapId,wave:this.wave,waveActive:this.waveActive,coins:this.coins,health:this.health,
      towers:this.towers.map(t=>({...t})),enemies:this.enemies.map(e=>({...e})),
      projectiles:this.projectiles.map(p=>({...p})),pending:[...this.pending],spawnMs:this.spawnMs,
      speed:this.speed,rngState:this.rng.getState(),tier:this.tier,score:this.score,kills:this.kills,
      charge:this.charge,nextId:this.nextId,freezeMs:this.freezeMs,remainder:this.remainder,
      waveHealth:this.waveHealth,wavesClean:this.wavesClean,endless:this.endless,used:this.used,
      spring:this.spring,lastGift:this.lastGift,gathered:this.gathered,leaf:this.leaf?{...this.leaf}:null
    };
  }
  applySnapshot(s:GardenSnapshot){
    validateSnapshot(s);
    this.mapId=s.mapId;this.wave=s.wave;this.waveActive=s.waveActive;
    this.coins=s.coins;this.health=s.health;this.speed=s.speed;
    this.towers=s.towers.map(t=>({...t}));
    this.enemies=s.enemies.map(e=>({...e}));
    this.projectiles=s.projectiles.map(p=>({...p}));this.pending=[...s.pending];
    this.spawnMs=s.spawnMs;this.rng.setState(s.rngState);
    this.tier=s.tier??1;this.score=s.score??0;this.kills=s.kills??0;this.charge=s.charge??65;
    this.freezeMs=s.freezeMs??0;this.remainder=s.remainder??0;
    this.wavesClean=s.wavesClean??0;this.waveHealth=s.waveHealth??this.health;
    this.spring=s.spring??0;this.lastGift=s.lastGift??0;this.gathered=s.gathered??0;this.leaf=s.leaf?{...s.leaf}:null;
    this.endless=s.endless??false;this.used=s.used??0;
    this.lost=this.health<=0;
    this.won=!this.lost&&!this.waveActive&&this.wave>=(this.endless?999:WAVE_COUNT);
    this.nextId=Math.max(s.nextId??1,...this.enemies.map(e=>e.id+1),...this.projectiles.map(p=>p.targetId+1));
  }
}

export const SAVE_FORMAT='ksu.game.save', SAVE_APP_ID='garden-defense';
export class SaveError extends Error{
  constructor(reason:string){super('garden-defense save rejected: '+reason);this.name='SaveError'}
}
const finite=(x:unknown,min=0,max=1e9):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x:unknown,min=0,max=1e9):x is number=>finite(x,min,max)&&Number.isInteger(x);
const point=(p:Point)=>p&&finite(p.x,-1,11)&&finite(p.y,0,7);
export function validateSnapshot(s:GardenSnapshot){
  if(!s || !integer(s.mapId,0,FIELDS.length-1)||!integer(s.wave,0,s.endless?999:WAVE_COUNT)||
    typeof s.waveActive!=='boolean'||!integer(s.coins)||!integer(s.health,0,20)||
    (s.waveActive&&(!s.health||!s.wave))||
    !Array.isArray(s.towers)||s.towers.length>SITE_COUNT||
    !Array.isArray(s.enemies)||s.enemies.length>400||!Array.isArray(s.projectiles)||s.projectiles.length>200||
    !Array.isArray(s.pending)||s.pending.length>40||(!finite(s.spawnMs)||s.spawnMs>=1100)||
    ![1,2].includes(s.speed)||!integer(s.rngState,1,0xffffffff)||
    (s.endless!==undefined&&(typeof s.endless!=='boolean'||s.endless&&s.wave<10))||
    (s.remainder!==undefined&&(!finite(s.remainder)||s.remainder>=stepMs)))throw new SaveError('invalid checkpoint fields');
  for(const [v,max] of [[s.kills,1e7],[s.charge,100],[s.tier,2],[s.score,1e9],[s.nextId,1e7],[s.freezeMs,2700],
    [s.waveHealth,20],[s.wavesClean,s.wave],[s.used,1e6]] as const)if(v!==undefined&&!integer(v,0,max))throw new SaveError('invalid counters');
  if((s.lastGift!==undefined&&(![0,3,7].includes(s.lastGift)||s.lastGift>s.wave))||
    (s.spring!==undefined&&!integer(s.spring,0,s.wave<3?0:s.wave<7?1:2))||
    (s.gathered!==undefined&&!integer(s.gathered,0,s.kills??0))||
    (s.leaf!=null&&(!s.waveActive||!point(s.leaf)||!integer(s.leaf.life,1,4100))))throw new SaveError('invalid harvest');
  const sites=new Set<number>(),ids=new Set<number>();
  for(const t of s.towers){
    if(!t||!integer(t.site,0,SITE_COUNT-1)||sites.has(t.site)||!ROLES.includes(t.role)||
      !integer(t.level,1,3)||!finite(t.cooldownMs,0,900)||
      (t.mastery!==undefined&&(t.level!==3||!['power','craft'].includes(t.mastery)))||
      (t.focus!==undefined&&!['first','last','strong'].includes(t.focus))||
      (t.hits!==undefined&&!integer(t.hits,0,1e12)))throw new SaveError('invalid tower');
    sites.add(t.site);
  }
  for(const e of s.enemies){
    if(!point(e)||!integer(e.id,1,1e7)||ids.has(e.id)||!KINDS.includes(e.kind)||!finite(e.hp,.000001)||
      !finite(e.speed,.01,6)||!finite(e.slowMs,0,2000)||!integer(e.waypointIndex,0,pathForMap(s.mapId).length-1)||
      (e.maxHp!==undefined&&!finite(e.maxHp,e.hp)))throw new SaveError('invalid pest');
    ids.add(e.id);
  }
  for(const p of s.projectiles){
    if(!point(p)||!sites.has(p.towerSite)||!integer(p.targetId,1,1e7)||!finite(p.damage,.01,1000)||
      typeof p.splash!=='boolean'||typeof p.slow!=='boolean'||(p.spark!==undefined&&typeof p.spark!=='boolean')||
      (p.craft!==undefined&&typeof p.craft!=='boolean'))throw new SaveError('invalid projectile');
  }
  if(s.pending.some(k=>!KINDS.includes(k)))throw new SaveError('invalid queue');
}
export function encodeSave(game:GardenDefenseSession){
  return JSON.stringify({format:SAVE_FORMAT,schemaVersion:1,appId:SAVE_APP_ID,kind:'logical-snapshot',
    gameBuild:'rules-2',contentVersion:'2',payload:game.snapshot()});
}
export function decodeSave(text:string,maxBytes=8*1024*1024):{payload:GardenSnapshot}{
  if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)throw new SaveError('document exceeds the size limit');
  let env;
  try{env=JSON.parse(text)}catch{throw new SaveError('document is not valid JSON')}
  if(!env||env.format!==SAVE_FORMAT||env.schemaVersion!==1||env.appId!==SAVE_APP_ID||env.kind!=='logical-snapshot'||
    !['1','2'].includes(env.contentVersion)||env.gameBuild!=='rules-'+env.contentVersion||!env.payload)throw new SaveError('wrong envelope');
  const s=env.payload;
  if(env.contentVersion==='1'){
    if(!integer(s.mapId,0,2)||!integer(s.wave,0,10))throw new SaveError('invalid legacy garden');
    if(Array.isArray(s.pending)&&!s.pending.length&&finite(s.spawnMs)&&s.spawnMs>=1100)s.spawnMs=0;
  }
  validateSnapshot(s);
  return {payload:s};
}
export function sessionFromSave(envelope:{payload:GardenSnapshot}){
  return new GardenDefenseSession('restore',envelope.payload.mapId,envelope.payload);
}
