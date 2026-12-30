// @ts-ignore Node built-in
import test from 'node:test';
// @ts-ignore Node built-in
import assert from 'node:assert/strict';
import {GardenDefenseSession as Garden, encodeSave, decodeSave, sessionFromSave, towerDamage, towerRange, type Tier, type TowerRole} from '../src/model/garden.ts';
import {FIELDS,DIFFICULTIES} from '../src/model/fields.ts';

const reopen=(g:Garden)=>sessionFromSave(decodeSave(encodeSave(g)));
test('a rules-1 checkpoint in flight still opens, then runs on fixed ticks',()=>{
  const old=JSON.stringify({format:'ksu.game.save',schemaVersion:1,contentVersion:'1',gameBuild:'rules-1',
    appId:'garden-defense',kind:'logical-snapshot',payload:{
      mapId:0,wave:1,waveActive:true,coins:50,health:20,towers:[{site:7,role:'rapid',level:1,cooldownMs:45.5}],
      enemies:[{id:1,kind:'bug',hp:6,speed:.5,slowMs:0,waypointIndex:0,x:.2,y:4}],
      projectiles:[{towerSite:7,targetId:1,x:.8,y:4,damage:4,splash:false,slow:false}],
      pending:[],spawnMs:5380,speed:1,rngState:21}});
  const game=sessionFromSave(decodeSave(old));
  assert.equal(game.spawnMs,0);
  for(let i=0;i<30;i++)game.advance(100);
  assert.equal(game.kills,1);
  assert.equal(game.waveActive,false);
  assert.deepEqual(reopen(game).snapshot(),game.snapshot());
});

test('phase, upgrade paths, income, targeting and atomic refunds',()=>{
  const g=new Garden();
  g.coins=1000;
  assert.equal(g.buildTower(-1,'slow'),false);
  assert.equal(g.buildTower(8,'slow'),false);
  assert.equal(g.buildTower(1,'spark'),true);
  assert.equal(g.buildTower(1,'rapid'),false);
  g.upgradeTower(1);g.upgradeTower(1,'craft');
  assert.equal(g.towers[0].mastery,'craft');
  assert.equal(g.upgradeTower(1),false);
  assert.equal(g.refundFor(1),85);
  g.sellTower(1);g.sellTower(1);
  assert.equal(g.coins,915);
  g.buildTower(2,'rapid');g.buildTower(5,'rapid');
  for(const i of [2,5]){g.upgradeTower(i);g.upgradeTower(i,i===2?'power':'craft')}
  assert.ok(towerRange(g.towers[0])<towerRange(g.towers[1]));
  assert.ok(towerDamage(g.towers[0])>towerDamage(g.towers[1]));
  assert.equal(g.continueEndless(),false);
  assert.equal(g.cast('sun'),false);
  assert.equal(g.gift('fruit'),false);
});
test('a gift can only be claimed once even after recovery',()=>{
  const g=new Garden();g.wave=3;
  assert.equal(g.gift('fruit'),false);
  assert.equal(g.gift('spring'),true);
  const other=reopen(g);
  assert.equal(other.spring,1);
  assert.equal(other.gift('seeds'),false);
  other.wave=7;other.health=19;
  assert.equal(other.gift('fruit'),true);
  assert.equal(other.health,20);
  assert.equal(other.gift('spring'),false);
});
test('an active spell stops movement, spends magic once and survives a reload',()=>{
  const g=new Garden();
  g.startWave();g.advance(500);g.advance(500);g.advance(500);
  g.charge=100;assert.equal(g.cast('rain'),true);
  assert.equal(g.cast('sun'),false);
  const x=g.enemies[0].x,other=reopen(g);
  g.advance(247.3);other.advance(247.3);
  assert.equal(g.enemies[0].x,x);assert.deepEqual(g.snapshot(),other.snapshot());
});
test('fatal leaks never pay wave rewards or produce a simultaneous victory',()=>{
  const g=new Garden();g.wave=9;g.health=1;g.startWave();const before=g.coins;
  for(let i=0;i<300&&g.waveActive;i++)g.advance(250);
  assert.equal(g.won,false);assert.equal(g.lost,true);
  assert.equal(g.coins,before);assert.equal(g.health,0);assert.equal(g.waveActive,false);
  assert.equal(g.startWave(),false);
  assert.equal(reopen(g).lost,true);
});
test('1x, 2x and mid-wave recovery have identical rules at equal simulated time',()=>{
  const a=new Garden('exact',2);a.coins=500;
  const roles:TowerRole[]=['rapid','slow','spark','splash'];
  roles.forEach((r,i)=>a.buildTower(i,r));a.wave=7;a.startWave();
  let b=reopen(a);b.setSpeed(2);
  let leaf=false;
  for(let i=0;i<260&&a.waveActive;i++){
   a.advance(200);b.advance(50);b.advance(50);
   if(a.leaf){
    assert.equal(b.gather(),true);
    assert.equal(a.gather(),true);assert.equal(a.gather(),false);
    leaf=true;
   }
   if(i%9===0)b=reopen(b);
   assert.deepEqual({...b.snapshot(),speed:1},a.snapshot());
  }
  assert.ok(leaf);assert.ok(a.gathered);
  assert.equal(a.waveActive,false);
});
test('reject malformed geometry, enum values, wave and timing data',()=>{
  const g=new Garden();g.buildTower(0,'slow');g.startWave();g.advance(500);g.advance(500);g.advance(500);
  for(const mutation of [
    (s:any)=>s.enemies[0].x=1e8,(s:any)=>s.towers[0].role='toString',
    (s:any)=>s.towers.push({...s.towers[0]}),(s:any)=>s.wave=11,(s:any)=>s.pending.push('constructor'),
    (s:any)=>s.leaf={x:2,y:7,life:Infinity},(s:any)=>s.spring=2,(s:any)=>s.remainder=20,
    (s:any)=>s.waveActive='yes',(s:any)=>s.towers[0].focus='random',
  ]){
   const doc=JSON.parse(encodeSave(g));
   mutation(doc.payload);assert.throws(()=>decodeSave(JSON.stringify(doc)));
  }
  for(const text of ['','null','{}','[]','0'])assert.throws(()=>decodeSave(text));
});

const openings=[
 [7,1,2,5,0,6,3,4],[7,1,5,6,2,3,4,0],[7,2,5,6,1,4,3,0],
 [7,1,5,6,2,0,4,3],[2,1,7,5,6,3,4,0],[7,1,2,5,6,4,0,3],
];
for(let field=0;field<FIELDS.length;field++)for(const tier of [0,1,2] as const){
 test(FIELDS[field].name+' · '+DIFFICULTIES[tier]+' progresses to a valid outcome and can resume',()=>{
  const roles:TowerRole[]=['rapid','splash','slow','spark','rapid','spark','splash','rapid'];
  let g=new Garden('campaign',field,undefined,tier as Tier);
  const play=()=>{
   if(g.giftReady)g.gift('spring');
   for(let i=0;i<8;i++){
    const site=openings[field][i],role=roles[i];
    if(!g.towers.some(t=>t.site===site)&&!g.buildTower(site,role))break;
    g.upgradeTower(site);g.upgradeTower(site,role==='rapid'?'power':'craft');
   }
   assert.equal(g.startWave(),true);assert.equal(g.startWave(),false);
   for(let step=0;step<400&&g.waveActive;step++){
    g.advance(200);if(g.leaf)g.gather();
    if(g.charge===100&&g.enemies.length>4)g.cast('sun');
    if(step===39)g=reopen(g);
   }
   assert.equal(g.waveActive,false);
  };
  for(let n=0;n<10&&!g.complete;n++)play();
  assert.ok(g.complete);
  if(tier<2)assert.ok(g.won);
  assert.deepEqual(reopen(g).snapshot(),g.snapshot());
  if(g.won){
   assert.ok(g.stars>=1&&g.stars<=3);
   assert.equal(g.continueEndless(),true);
   assert.equal(g.continueEndless(),false);
   play();assert.equal(g.wave,11);
   assert.equal(reopen(g).endless,true);
  }
 });
}
