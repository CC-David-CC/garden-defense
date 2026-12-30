import {bindGameWorkspace,type GameLaunch} from './game-workspace.ts';
import {GardenSound} from '../audio/synth.ts';
import {
  ENEMIES, GardenDefenseSession, ROLES, KINDS, TOWERS, WAVE_COUNT,
  decodeSave, encodeSave, sessionFromSave, sitesForMap, towerDamage, towerRange,
  type TowerRole, type Tier, type GardenSnapshot, type Mastery, type TowerInstance, type Gift,
} from '../model/garden.ts';
import {FIELDS, TITLES, DIFFICULTIES} from '../model/fields.ts';
import {Field,badge,preview} from './field.ts';
import {el,button,tool,pane,journal,soundPanel,syncSound,bindWindow,setText,icon} from '../../cabinet.mjs';

interface FileRecord{data:Uint8Array;version:string;status?:string}
interface FileContext{
 storage?:string;
 owner:string;
 valid():boolean;
 path(value:string):string;
 name(value:string):string;
 files:{
  temporary?:boolean;
  read(path:string):Promise<FileRecord>;
  write(path:string,data:Uint8Array,version:string|null):Promise<{version:string;status?:string}>;
  stat?(path:string):Promise<{version:string;status?:string;bytes:number}>;
  subscribe?(callback:()=>void):()=>void;
  sync():Promise<unknown>;
 };
}

export interface Host{
 session?():unknown;
 signal:AbortSignal;
 w?:{
  title?:string;
  ownerSub?:string;
  launchContext?:GameLaunch;
  gardenDefense?:{dirty:boolean};
 };
 ui:{
  make(tag:string,className?:string,text?:string):HTMLElement;
  textButton(label:string,action:()=>void):HTMLButtonElement;
  appInput(label:string,value?:string):HTMLInputElement;
  confirm(message:string,options?:{title?:string;confirmLabel?:string;cancelLabel?:string;danger?:boolean;signal?:AbortSignal}):Promise<boolean>;
 };
 storage:{
  signedInSubject():string|null;
  workspaceOwner?():string|null;
  workspaceMirrorContext?():Promise<FileContext>;
  mirrorFileContext():Promise<FileContext>;
  pickFile(options:{extensions:string[];signal?:AbortSignal}):Promise<string|null>;
  pickFolder(options:{signal?:AbortSignal}):Promise<string|null>;
 };
}

export interface ViewHandle{element:HTMLElement;dispose():void}


const VIEW_WIDTH=1000,VIEW_HEIGHT=600,CELL=100,BOARD_TOP=CELL/2;
const stack=()=>el('div','cd-stack');
const row=()=>el('div','cd-row');
const para=(s:string)=>el('p','',s);
const primary=(label:string,fn:()=>void)=>button(label,fn,'cd-primary');
const stars=(n:number)=>'★'.repeat(n)+'☆'.repeat(3-n);
const openingPlots=[7,7,7,7,2,1];

export async function startView(host:Host,signal:AbortSignal):Promise<ViewHandle>{
 const gameFiles=bindGameWorkspace(host,signal);
 if(!gameFiles.valid())throw Error('The workspace changed. Reopen this game.');
 const windowState=host.w?.gardenDefense??{dirty:false};
 if(host.w){host.w.gardenDefense=windowState;host.w.ownerSub=gameFiles.owner}
 const store=journal(host,'garden-defense'), audio=new GardenSound(store);
 let session=new GardenDefenseSession('new');
 let disposed=false,busy=false,paused=true,dirty=false,revision=0,selectedSite=7,frame=0;
 let savedPath:string|null=null,savedVersion:string|null=null,unwatch=()=>{},watchSerial=0,watchCheck=0;
 let active=false,lastUi='',lastHand='',lastTick=0,lastDraw=0,savedTime=0;
 let canRetry:GardenSnapshot|null=null,undo:GardenSnapshot|null=null;
 let hover:TowerRole|null=null,autoTimer=0,toastTimer=0,openTimer=0;
 const element=el('section','ks-cd gd-shell'),home=el('div','cd-home gd-home'),view=el('div','garden-view');
 view.hidden=true;
 const top=el('header','gd-top'),layout=el('div','garden-layout'),stageWrap=el('div','garden-stage-wrap');
 const side=el('div','garden-side'),hand=el('div','garden-controls');
 const game=new Field();
 game.setPosition(0,-BOARD_TOP);
 const bar=el('div','gd-stats'),mapLabel=el('span','gd-map'),wave=el('strong','gd-wave');
 const berries=el('span','gd-berries'),coins=el('span','gd-coins'),score=el('span','gd-score');
 const toast=el('div','cd-toast');toast.hidden=true;toast.setAttribute('role','status');
 const status=el('p','gd-status'),warning=el('p','gd-warning');warning.hidden=true;
 warning.setAttribute('role','status');status.setAttribute('role','status');
 const path=host.ui.appInput('Garden save path',host.w?.launchContext?.path||'/Garden Defense.game.json');
 const map={value:'0'};
 const menu=tool('menu','Game menu',()=>menuPane()),sound=tool('sound','Mute',()=>audio.toggle());
 const help=tool('help','Field guide',()=>guide(false)), homeSound=tool('sound','Mute',()=>audio.toggle());
 const speedButton=button('1×',()=>setSpeed(),'gd-speed');
 const pause=button('',()=>togglePause(),'gd-go cd-primary'),waveButton=button('Start wave',()=>startWave(),'gd-go cd-primary');
 const trail=el('div','gd-trail'),previewBox=el('div','gd-roster'),info=el('div','gd-info');
 const spark=el('div','gd-spark'),chargeLabel=el('strong'),meter=el('progress'),meterText=el('span','gd-percent');
 const rain=button('Rain',()=>spell('rain'),'gd-rain'),sun=button('Sun',()=>spell('sun'),'gd-sun');
 const harvest=el('div','gd-harvest'),ribbon=el('div','gd-ribbon'),ribbonDetail=el('div','gd-ribbon-detail');
 const stages=el('div','gd-waves'),detail=el('p');
 const bonus=button('Choose a gift',()=>giftPane(),'cd-primary gd-bonus');
 harvest.append(stages,detail,bonus);
 const pip=el('div','gd-pip'),tip=el('p');
 meter.max=100;meter.setAttribute('aria-label','Garden magic');
 chargeLabel.append(el('span','','Garden magic'),meterText);
 const spells=row();spells.append(rain,sun);
 rain.title='Rain · Freeze all pests for 2.7 seconds (R)';
 sun.title='Sun · Burn 36% of each pest’s full health, 9% for the queen (S)';
 spark.append(chargeLabel,meter,spells);pip.append(badge(8),tip);
 bar.append(badge(7),berries,badge(6),coins,score);
 top.append(menu,mapLabel,wave,bar,help,sound,speedButton,waveButton,pause);
 stageWrap.append(ribbon,game.canvas,ribbonDetail);
 side.append(trail,previewBox,info,spark,harvest,pip);
 layout.append(stageWrap,side);
 view.append(top,layout,hand);
 element.append(home,view,toast);
 const modal=pane(element);
 const valid=()=>!disposed&&!signal.aborted&&element.isConnected&&gameFiles.valid();
 const setDirty=(v:boolean)=>{dirty=v;windowState.dirty=v};
 function mark(){
  setDirty(true);revision++;
  clearTimeout(autoTimer);
  // Planning actions complete synchronously. Coalesce the snapshots of a frame.
  autoTimer=window.setTimeout(recover,0);
 }
 function say(text:string){
  if(!valid())return;
  status.textContent=text;
  if(modal.visible)return;
  toast.textContent=text;toast.hidden=false;
  clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>toast.hidden=true,2300);
 }
 function recover(){
  clearTimeout(autoTimer);
  if(!active||disposed||!gameFiles.valid())return;
  const checkpoint=encodeSave(session);
  if(!store.write('continue',{checkpoint,retry:canRetry})&&store.location==='Memory only')status.textContent='Quick resume is unavailable. Use Game files to keep this garden.';
  savedTime=performance.now();
 }
 function previous(){
  const record=store.read('continue');
  try{
   const saved=sessionFromSave(decodeSave(record.checkpoint));
   const prior=record.retry?new GardenDefenseSession('retry',saved.mapId,record.retry):null;
   return {saved,retry:prior?.mapId===saved.mapId&&!prior.waveActive&&!prior.complete?prior.snapshot():null};
  }catch{return null}
 }
 function records(){
  return FIELDS.map((_,i)=>DIFFICULTIES.map((_,d)=>{
   const raw=store.read('medal.'+i+'.'+d)||{};
   const number=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:0;
   return {stars:number(raw.stars,3),score:number(raw.score,1e9),wave:number(raw.wave,999)};
  }));
 }
 function award(){
  const all=records(),id=session.mapId,d=session.tier,old=all[id][d];
  store.write('medal.'+id+'.'+d,{stars:Math.max(old.stars,session.stars),score:Math.max(old.score,session.score),
    wave:Math.max(old.wave,session.wave-(session.lost?1:0))});
 }
 function unbind(){
  clearWatch();savedPath=savedVersion=null;path.value='/Garden Defense.game.json';
  warning.hidden=true;status.textContent='';
  if(host.w){delete host.w.launchContext;host.w.title='Garden Defense'}
 }
 function syncAudio(){
  syncSound(element,audio,sound);syncSound(element,audio,homeSound);
  game.dirty=true;
 }
 audio.onchange=syncAudio;
 syncAudio();
 function soundtrack(){
  void audio.play(!view.hidden&&session.waveActive&&(session.boss||session.endless)?'crown':'orchard');
 }
 function showBoard(reset=false){
  modal.hide();home.hidden=true;view.hidden=false;toast.hidden=true;
  if(reset){
   active=true;paused=true;selectedSite=openingPlots[session.mapId];undo=null;
   map.value=String(session.mapId);game.reset();lastHand=lastUi='';
   session.onEffect=e=>{game.effect(e);audio.foley(e)};
  }
  refresh();soundtrack();game.canvas.focus({preventScroll:true});
  if(reset)recover();
 }
 function newGarden(id:number,tier:Tier){
  if(busy||!valid())return;
  const replace=()=>{
   if(!valid())return;
   unbind();
   session=new GardenDefenseSession(crypto.randomUUID(),id,undefined,tier);
   revision++;setDirty(false);canRetry=null;showBoard(true);
  };
  const prior=active?session:previous()?.saved;
  if(prior&&!prior.complete&&(prior.wave||prior.towers.length)){
   const box=stack(),actions=row();
   box.append(para('Starting over replaces Quick resume for '+FIELDS[prior.mapId].name+'. Named checkpoints in Files stay intact.'));
   actions.append(button('Keep playing',()=>active?showBoard():title()),primary('Start over',replace));box.append(actions);
   modal.show('Leave this garden?',box,()=>active?showBoard():title());
  }else replace();
 }
 function title(){
  paused=true;
  if(active)recover();
  modal.hide();view.hidden=true;home.hidden=false;toast.hidden=true;
  const old=active?session:previous()?.saved;
  const mark=el('h1','gd-title');
  mark.append(el('span','','Garden'),el('span','','Defense'));
  const menu=el('div','cd-home-menu'),tools=el('div','cd-home-tools');
  tools.append(homeSound,tool('trophy','Garden records',()=>gardens(true)));
  const resume=()=>{
   if(active){showBoard();if(session.complete)outcome();return}
   const progress=previous();
   if(!progress){newGarden(0,1);return}
   session=progress.saved;canRetry=progress.retry;showBoard(true);
   if(session.complete)outcome();
  };
  menu.append(primary(old?'Continue':'Play campaign',resume),
    button('Choose garden',()=>gardens(false)),button('Field guide',()=>guide(true)),
    button('Game files',()=>filePane(title)),button('Settings',()=>settings(title)));
  const hint=el('div','cd-menu-hint',old?FIELDS[old.mapId].name+'  ·  '+(old.won?'Complete':old.lost?'Try again':'Wave '+Math.min(old.wave+Number(!old.waveActive),999))+'  ·  '+store.location:'');
  hint.hidden=!old;
  home.replaceChildren(mark,menu,hint,tools);soundtrack();
 }
 function gardens(recordsOnly:boolean,selected=active?session.mapId:previous()?.saved.mapId??0,tier:Tier=active?session.tier:previous()?.saved.tier??1){
  const all=records(),box=stack(),grid=el('div','gd-fields');
  const sum=all.reduce((n,d)=>n+Math.max(...d.map(x=>x.stars)),0);
  const levels=row();
  DIFFICULTIES.forEach((d,i)=>{
   const b=button(d,()=>gardens(recordsOnly,selected,i as Tier),i===tier?'cd-primary':'');
   b.setAttribute('aria-pressed',String(i===tier));levels.append(b);
  });
  box.append(levels,para(['More starting coins and gentler pests.','Standard pace. Earn three stars with all 20 berries.','Tougher pests for veteran gardeners.'][tier]));
  for(let i=0;i<FIELDS.length;i++){
   const f=FIELDS[i],r=all[i][tier];
   const b=button('',()=>gardens(recordsOnly,i,tier),'gd-card'+(i===selected?' gd-chosen':''));
   b.setAttribute('aria-pressed',String(i===selected));
   b.append(preview(i),el('span','',f.name),el('span','gd-stars',stars(r.stars)));
   if(recordsOnly)b.append(el('small','','Best '+r.score+' · '+r.wave+' waves'));
   grid.append(b);
  }
  const f=FIELDS[selected],details=el('div','gd-brief'),begin=primary('Play '+f.name,()=>newGarden(selected,tier));
  details.append(badge(8),para(f.story+' '+f.rule));box.append(grid);
  if(recordsOnly){
   box.append(para('Best garden ratings · '+sum+' / 18 stars. '+(sum===18?'Pip has a golden harvest!':'Keep at least 14 berries for two stars. Finish untouched for three.')));
  }else box.append(details);
  begin.classList.add('gd-begin');box.append(begin);
  modal.show(recordsOnly?'Garden records':'Choose a garden',box,title,'cd-wide');
 }
 function guide(atTitle:boolean){
  const back=atTitle?title:()=>showBoard();
  if(!atTitle){paused=true;refresh()}
  const box=stack(),list=el('div','gd-book');
  box.append(para('Guard the glasshouse for ten waves. Pick a numbered stump, then a tower. Save your berries by stopping pests before they reach the door. A clear wave pays coins. A perfect wave earns six more.'));
  function entry(id:number,label:string,text:string){
   const line=el('div','gd-brief'),body=el('div');
   body.append(el('h3','',label),para(text));line.append(badge(id),body);list.append(line);
  }
  ROLES.forEach((r,i)=>{const t=TOWERS[r];entry(i,t.name+' · '+t.cost,t.detail+' '+t.craft+' — '+t.skill)});
  KINDS.forEach((r,i)=>{const e=ENEMIES[r];entry(9+i,e.name+' · '+e.leak+(e.leak===1?' berry':' berries'),e.detail)});
  box.append(list,el('h3','','Pip’s tricks'),
   para('Place towers even during a wave. Upgrade twice, choosing raw power or a specialty. Change aim to the front pest, the toughest, or the last. Selling returns half your investment.'),
   para('Tap a falling gold token or press G before its ring runs out for 100 points and 8% magic. Pick one gift after waves 3 and 7. Finishing with 14 berries earns a second star. Defend all ten waves without a single leak for three.'),
   para('Defeated pests refill magic. At 100%, Rain freezes the lane for 2.7 seconds. Sun burns 36% of every pest’s maximum health, or 9% against the queen.'),
   el('h3','','Keys'),para('1–8 or arrows select a stump. A, C, F and T build a Sling, Mortar, Frostbell or Coil. U upgrades for power, I for specialty. R and S cast Rain and Sun. Space starts or pauses. X changes speed. Ctrl+Z undoes a planning move. Esc opens the menu.'),
   primary('Got it',back));
  modal.show('Pip’s field guide',box,back,'cd-wide');
 }
 function settings(back:()=>void){
  const box=stack();box.append(soundPanel(audio),el('h3','','Soundtrack'),para('Orchard Swing  ·  The Crown Arrives'),
    el('p','cd-note','Quick resume · '+store.location+'. Use Game files for a named save.'),primary('Done',back));
  modal.show('Settings',box,back);
 }
 function menuPane(){
  if(busy)return;
  paused=true;refresh();recover();
  const box=stack();
  if(session.giftReady)box.append(button('Choose a gift',giftPane,'cd-primary'));
  box.append(para(FIELDS[session.mapId].name+' · '+DIFFICULTIES[session.tier]+' · '+session.score+' points'),
   primary(session.complete?'Show results':session.waveActive?'Resume':'Back to garden',()=>{
    if(session.complete)outcome();
    else {paused=!session.waveActive;showBoard()}
   }),button('Game files',()=>filePane(menuPane)),button('Field guide',()=>guide(false)),button('Settings',()=>settings(menuPane)),
   button('Restart garden',()=>newGarden(session.mapId,session.tier)),button('Title screen',title));
  if(!warning.hidden)box.prepend(para(warning.textContent||'Check Game files.'));
  modal.show('Garden Defense',box,()=>showBoard());
 }
 function filePane(back:()=>void){
  paused=true;refresh();
  const box=stack(),buttons=row();
  const folder=button('Choose folder',()=>void chooseFolder());
  const openBtn=button(gameFiles.openLabel,()=>void loadFile()),saveBtn=primary(gameFiles.saveLabel,()=>void save());
  saveBtn.disabled=!active;
  buttons.append(openBtn,saveBtn);
  const label=el('label','gd-file','Checkpoint name');label.append(path);
  box.append(label,folder,buttons,warning,status,para(gameFiles.temporary?gameFiles.guestHint:'Your saved file stays separate from Quick resume.'));
  if(!active)box.append(para('Start or continue a garden to save it.'));
  modal.show('Game files',box,()=>{if(!busy)back()});
 }
 async function loadFile(){
  const old=session;
  await open();
  if(!valid())return;
  if(old!==session){
   canRetry=null;showBoard(true);
   if(session.complete)outcome();
   else say(session.waveActive?'Loaded and paused. Select Resume.':'Garden loaded.');
  }
 }
 function outcome(){
  paused=true;refresh();
  const won=session.won,id=session.mapId,box=stack(),actions=row();
  box.classList.add('cd-end');
  const message=won?FIELDS[id].epilogue:session.endless?'You held the lane for '+(session.wave-1)+' complete waves.':FIELDS[id].tip;
  box.append(badge(won?8:13),el('h3','',won?stars(session.stars):'Wave '+session.wave+' · '+FIELDS[id].name),para(message),
   para(session.score+' points  ·  '+session.kills+' pests  ·  '+session.wavesClean+' perfect waves'));
  const next=()=>{
    unbind();session=new GardenDefenseSession(crypto.randomUUID(),id+1,undefined,session.tier);
    revision++;setDirty(false);canRetry=null;showBoard(true);
  };
  if(won&&id<FIELDS.length-1)actions.append(primary('Next garden',next));
  if(won&&!session.endless)actions.append(button('Endless mode',()=>{
   session.continueEndless();canRetry=null;mark();showBoard();
  }));
  if(!won&&canRetry)actions.append(primary('Retry wave',()=>{
   if(!canRetry)return;
   session=new GardenDefenseSession('retry',id,canRetry);canRetry=null;mark();showBoard(true);
  }));
  actions.append(button('Play again',()=>newGarden(id,session.tier)),button('Title screen',title));
  box.append(actions);
  modal.show(won?(id===5?'Harvest festival!':'Garden saved!'):'Out of berries',box,()=>showBoard());
 }
 function gather(){
  if(!busy&&session.gather()){
   mark();audio.build(true);refresh();say('Gold leaf · +100 points · +8% magic');
  }
 }
 function giftPane(){
  if(!session.giftReady||busy)return;
  paused=true;toast.hidden=true;
  const box=stack();
  box.append(para('Wave '+session.wave+' is clear. The neighbors brought supplies. Pick one before starting the next wave.'));
  const gifts:[Gift,string,string,number][]=[
    ['spring','Clockwork spring','Cut all tower cooldowns by 9% for the rest of this garden.',3],
    ['seeds','Seed stash','Add 35 coins to spend right away.',6],
    ['fruit','Fresh delivery','Restore up to four missing berries.',7],
  ];
  for(const [key,name,note,img] of gifts){
   const b=button('',()=>{
    if(!session.gift(key))return;
    undo=null;mark();audio.build(true);showBoard();recover();
   },'gd-gift');
   const body=el('span');body.append(el('b','',name),el('small','',note));
   b.append(badge(img),body);b.disabled=key==='fruit'&&session.health>=20;box.append(b);
  }
  modal.show('A gift for Pip',box,()=>showBoard());
 }
 function selectSite(index:number){
  if(busy||!valid()||session.complete)return;
  selectedSite=index;session.openBuildMenu(index);hover=null;game.dirty=true;refresh();
 }
 function edit(action:()=>boolean,up=false){
  if(busy||!valid()||session.complete)return;
  const prior=session.waveActive?null:session.snapshot();
  if(!action())return;
  undo=prior;
  hover=null;game.dirty=true;audio.build(up);mark();refresh();
 }
 function undoEdit(){
  if(!undo||session.waveActive||busy||session.complete)return;
  session.applySnapshot(undo);undo=null;mark();game.dirty=true;refresh();
 }
 const build=(r:TowerRole)=>edit(()=>session.buildTower(selectedSite,r));
 const upgrade=(m:Mastery)=>edit(()=>session.upgradeTower(selectedSite,m),true);
 const sell=()=>edit(()=>session.sellTower(selectedSite));
 function spell(s:'rain'|'sun'){
  if(!busy&&session.cast(s)){
   mark();refresh();
   if(!session.waveActive)waveOver();
  }
 }
 function setSpeed(){
  if(busy||session.complete)return;
  session.setSpeed(session.speed===1?2:1);mark();refresh();
 }
 function togglePause(){
  if(busy||!valid()||!session.waveActive)return;
  paused=!paused;if(paused)recover();else audio.unlock();refresh();
 }
 function startWave(){
  if(busy||!valid())return;
  if(session.complete){outcome();return}
  if(session.giftReady){giftPane();return}
  if(!session.towers.length&&session.coins>=50){say('Choose a stump and build a tower first.');return}
  const retry=session.snapshot();
  if(!session.startWave())return;
  canRetry=retry;undo=null;paused=false;mark();audio.unlock();audio.start(session.boss);soundtrack();refresh();recover();
 }
 function waveOver(){
  paused=true;mark();recover();soundtrack();
  if(session.complete){award();audio.result(session.won);outcome()}
  else if(session.giftReady){audio.result(true);giftPane()}
  else {audio.result(true);say('Wave '+session.wave+' clear  ·  +'+session.reward+' coins'+(session.health===session.waveHealth?'  ·  Perfect!':''))}
 }
 function handButtons(selected?:TowerInstance){
  const key=[selectedSite,selected?.role,selected?.level,selected?.focus,selected?.mastery,!!undo,session.complete].join('/');
  if(key!==lastHand){
   lastHand=key;hand.replaceChildren();
   const label=el('div','gd-plot');
   const back=tool('back','Previous site',()=>selectSite((selectedSite+7)%8)),next=tool('back','Next site',()=>selectSite((selectedSite+1)%8));
   next.classList.add('gd-next');
   label.append(back,el('span','','Plot '+(selectedSite+1)),next);
   hand.append(label);
   const add=(name:string,detail:string,action:()=>void,cost:number,id=-1)=>{
    const b=button('',action,'gd-seed');
    b.dataset.cost=String(cost);
    if(id>=0)b.append(badge(id));
    const words=el('span','gd-price');
    words.append(el('b','',name),el('small','',detail));b.append(words);
    hand.append(b);return b;
   };
   if(!selected){
    ROLES.forEach((r,i)=>{
     const t=TOWERS[r],b=add(t.name,t.cost+' coins',()=>build(r),t.cost,i);
     b.title=t.detail;
     b.setAttribute('aria-label','Build '+t.name+' for '+t.cost+' coins');
     const hint=()=>{hover=r;game.dirty=true;showTip()};
     const reset=()=>{hover=null;game.dirty=true;showTip()};
     b.onpointerenter=e=>{if(e.pointerType==='mouse')hint()};b.onpointerleave=reset;b.onfocus=hint;b.onblur=reset;
     b.draggable=true;
     // On touch, a short tap builds on the selected plot. A drag builds
     // only if the finger actually finishes on an empty garden plot.
     b.style.touchAction='none';
     b.onpointerdown=event=>{
      if(event.pointerType==='mouse'||b.disabled)return;
      const x=event.clientX,y=event.clientY,pointer=event.pointerId;
      let drag=false;
      b.setPointerCapture(pointer);
      b.onpointermove=ev=>{
       if(ev.pointerId!==pointer||Math.hypot(ev.clientX-x,ev.clientY-y)<10)return;
       drag=true;hint();
      };
      const finish=(ev:PointerEvent)=>{
       if(ev.pointerId!==pointer)return;
       b.onpointermove=b.onpointerup=b.onpointercancel=null;
       if(!drag)return;
       reset();
       // Suppress only the synthetic click following this drag.
       const suppress=(click:MouseEvent)=>{click.preventDefault();click.stopImmediatePropagation()};
       b.addEventListener('click',suppress,{capture:true,once:true});
       setTimeout(()=>b.removeEventListener('click',suppress,true),360);
       if(ev.type==='pointerup'&&boardClick(ev)!==undefined)build(r);
      };
      b.onpointerup=b.onpointercancel=finish;
     };
     b.ondragstart=e=>{e.dataTransfer?.setData('application/x-garden',r);hint()};
     b.ondragend=reset;
    });
   }else{
    const t=TOWERS[selected.role];
    if(selected.level===1)add('Upgrade','25 coins',()=>upgrade('power'),25,ROLES.indexOf(selected.role)).title='Stronger shots and longer reach';
    else if(selected.level===2){
     add('Power','50 coins',()=>upgrade('power'),50,ROLES.indexOf(selected.role)).title='Highest direct damage';
     add(t.craft,'50 coins',()=>upgrade('craft'),50).title=t.skill;
    }else add(selected.mastery==='craft'?t.craft:'Power','Max level',()=>{},-1,ROLES.indexOf(selected.role));
    add('Aim',selected.focus==='strong'?'Strongest':selected.focus==='last'?'Last':'First',()=>{
     edit(()=>{selected.focus=selected.focus==='strong'?'last':selected.focus==='last'?'first':'strong';return true});
    },0);
    add('Sell','+'+session.refundFor(selectedSite)+' coins',sell,0).classList.add('gd-sell');
   }
   if(undo)hand.append(tool('reset','Undo last change',undoEdit));
  }
  hand.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach(b=>{
   const cost=Number(b.dataset.cost);
   b.disabled=session.complete||session.coins<cost||cost<0;
  });
 }
 function showTip(){
  const g=session,t=g.towers.find(x=>x.site===selectedSite),spec=t?TOWERS[t.role]:null;
  const text=g.leaf?'Tap the gold leaf for magic and points!':hover?TOWERS[hover].detail:t&&spec?
    (t.level===2?'Power for damage or '+spec.craft+'. '+spec.skill:
     t.level===3&&t.mastery==='craft'?spec.skill:t.level===3?'Power mastery. Pick another plot to build.':spec.detail):
    g.complete?'Select Results to play again.':!g.towers.length?FIELDS[g.mapId].tip:
    g.charge===100&&g.waveActive?'Rain freezes the road. Sun burns every pest.':
    g.wave===0?'Start the wave when you’re ready.':g.wave===2?'Cold strips armor. Try pairing a Frostbell with a Sling.':
    g.wave===4||g.wave===9?'Queen Violet is coming. Aim at Strongest with your best tower.':FIELDS[g.mapId].rule;
  setText(tip,text);
  setText(ribbon,FIELDS[g.mapId].name+'  ·  '+DIFFICULTIES[g.tier]+'  ·  '+g.score+' pts');
  const summary=t&&spec?spec.name+' · Lv '+t.level:'Plot '+(selectedSite+1)+' · Empty';
  const detail=t?'Damage '+towerDamage(t)+'  ·  Range '+towerRange(t).toFixed(1)+'  ·  Dealt '+(t.hits??0):hover?'Range '+TOWERS[hover].range.toFixed(1):'Choose a tower below';
  setText(ribbonDetail,summary+'  ·  '+detail);
  if(info.textContent!==summary+detail)info.replaceChildren(el('strong','',summary),el('span','',detail));
 }
 function refresh(){
  const g=session;
  setText(mapLabel,FIELDS[g.mapId].name);
  setText(wave,(g.endless?'∞ ':'Wave ')+(g.wave+Number(!g.complete&&!g.waveActive))+(g.endless?'':' / 10'));
  setText(coins,g.coins);setText(berries,g.health);setText(score,g.score+' pts');
  setText(speedButton,g.speed+'×');speedButton.title='Speed '+g.speed+'× (X)';
  waveButton.hidden=g.waveActive;waveButton.disabled=busy;
  setText(waveButton,g.complete?'Results':g.giftReady?'Gift':g.wave?'Next wave':'Start wave');
  pause.hidden=!g.waveActive;setText(pause,paused?'Resume':'Pause');
  pause.classList.toggle('cd-primary',paused);
  pause.setAttribute('aria-label',paused?'Resume':'Pause');
  setText(meterText,g.charge+'%');if(meter.value!==g.charge)meter.value=g.charge;
  rain.disabled=sun.disabled=g.charge<100||!g.enemies.length||g.freezeMs>0||!g.waveActive;
  const n=g.wave+Number(!g.waveActive&&!g.complete),flow=n+':'+g.wavesClean+':'+g.spring+':'+g.gathered;
  bonus.hidden=!g.giftReady;
  if(stages.dataset.key!==flow){
   stages.dataset.key=flow;stages.replaceChildren();
   for(let i=0;i<10;i++){
    const phase=i+1;
    const bud=el('span',phase<n?'done':phase===n?'current':'',phase%5===0?'♛':'');
    stages.append(bud);
   }
   setText(detail,g.wavesClean+' perfect waves · '+g.gathered+' leaves'+(g.spring?' · '+g.spring+' springs':''));
  }
  const roster=g.waveActive?[...g.enemies.map(e=>e.kind),...g.pending]:g.complete?[]:g.nextWave;
  const key=[g.mapId,g.wave,g.waveActive,paused,g.complete,...roster].join(':');
  if(key!==lastUi){
    lastUi=key;

    setText(trail,g.complete?(g.won?'Victory':'Defeat'):g.waveActive?(paused?'Paused':g.remaining+' approaching'):'Next · '+(TITLES[n-1]??'Endless '+n));
    previewBox.replaceChildren();
    for(const [i,k] of KINDS.entries()){
     const amount=roster.filter(x=>x===k).length;
     if(!amount)continue;
     const group=el('span','gd-count');
     group.title=ENEMIES[k].name+' · '+ENEMIES[k].detail;
     group.setAttribute('aria-label',amount+' '+ENEMIES[k].name);
     group.append(badge(i+9),el('b','',String(amount)));previewBox.append(group);
    }
    if(g.complete)previewBox.append(el('span','',g.kills+' pests stopped'));
  }
  handButtons(g.towers.find(t=>t.site===selectedSite));showTip();
  stageWrap.classList.toggle('is-paused',g.waveActive&&paused);
 }
 const boardClick=(event:PointerEvent)=>{
  const rect=game.canvas.getBoundingClientRect();
  if(!rect.width||!rect.height||event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;
  const x=(event.clientX-rect.left)/rect.width*VIEW_WIDTH/CELL,y=((event.clientY-rect.top)/rect.height*VIEW_HEIGHT+BOARD_TOP)/CELL;
  let best=0,distance=Infinity;
  sitesForMap(session.mapId).forEach((site,index)=>{const d=Math.hypot(site.x-x,site.y-y);if(d<distance){best=index;distance=d}});
  if(distance<Math.max(.74,220/rect.width)){selectSite(best);return best}
 };
 stageWrap.addEventListener('pointerdown',e=>{
  if(!session.leaf||busy)return;
  const r=game.canvas.getBoundingClientRect();
  const x=r.left+r.width*session.leaf.x/10,y=r.top+r.height*(session.leaf.y-.5)/6;
  if(Math.hypot(x-e.clientX,y-e.clientY)<Math.max(22,r.width*.045)){
   e.preventDefault();e.stopImmediatePropagation();gather();
  }
 },{signal,capture:true});
 stageWrap.addEventListener('pointerdown',boardClick,{signal});
 stageWrap.ondragover=e=>{if(e.dataTransfer?.types.includes('application/x-garden'))e.preventDefault()};
 stageWrap.ondrop=e=>{
  const r=e.dataTransfer?.getData('application/x-garden') as TowerRole;
  if(r&&ROLES.includes(r)){e.preventDefault();if(boardClick(e as unknown as PointerEvent)!==undefined)build(r)}
 };
 function key(e:KeyboardEvent){
  if(busy||!valid()||e.defaultPrevented||modal.visible||e.repeat||e.altKey||view.hidden)return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){if(k==='z'){e.preventDefault();undoEdit()}return}
  if(k===' '&&(e.target as HTMLElement)?.tagName==='BUTTON')return;
  const actions:Record<string,()=>void>={
    arrowleft:()=>selectSite((selectedSite+7)%8),arrowright:()=>selectSite((selectedSite+1)%8),
    arrowup:()=>selectSite((selectedSite+4)%8),arrowdown:()=>selectSite((selectedSite+4)%8),
    g:gather,a:()=>build('rapid'),c:()=>build('splash'),f:()=>build('slow'),t:()=>build('spark'),
    u:()=>upgrade('power'),i:()=>upgrade('craft'),s:()=>spell('sun'),r:()=>spell('rain'),
    ' ':()=>session.waveActive?togglePause():startWave(),x:setSpeed,m:()=>audio.toggle(),escape:menuPane
  };
  if(/^[1-8]$/.test(k))selectSite(Number(k)-1);
  else if(Object.hasOwn(actions,k))actions[k]();else return;
  e.preventDefault();e.stopPropagation();
 }
 element.addEventListener('keydown',key,{signal});
 const suspend=()=>{if(!paused){paused=true;recover();refresh()}};
 const watchWindow=()=>{if(document.hidden)suspend()};
 const cleanup=bindWindow(element,signal,audio,suspend);
 const draw=()=>{if(!view.hidden)game.draw(session,selectedSite,performance.now(),0,audio.options.reduced,audio.options.contrast,hover)};
 function loop(time:number){
  if(disposed||signal.aborted)return;
  const delta=lastTick?Math.min(125,time-lastTick):0;lastTick=time;
  if(valid()&&!view.hidden&&!modal.visible){
   if(!paused&&!busy&&session.waveActive){
    const wasActive=session.waveActive;
    session.advance(delta);
    if(!dirty)mark();
    if(wasActive&&!session.waveActive)waveOver();
    if(time-savedTime>3500)recover();
    refresh();
   }
   if(game.dirty||time-lastDraw>=(paused?audio.options.reduced?500:100:15)){
    game.draw(session,selectedSite,time,Math.min(100,time-lastDraw),audio.options.reduced,audio.options.contrast,hover);
    lastDraw=time;
   }
  }
  frame=requestAnimationFrame(loop);
 }
 function clearWatch(){watchSerial++;watchCheck++;unwatch();unwatch=()=>{}}
 function watch(context:FileContext,target:string,version:string){
  clearWatch();const serial=watchSerial;
  const check=async()=>{const id=++watchCheck;if(!valid()||!gameFiles.current(context)||savedPath!==target||savedVersion!==version)return;let text='';try{const current=context.files.stat?await context.files.stat(target):await context.files.read(target);text=current.status==='conflict'?'This save has conflicting copies. Resolve them in Files.':current.version!==version?'The saved garden changed. Your current game is unchanged; save a copy or reopen it.':''}catch{text='The saved garden is unavailable. Your current game is unchanged.'}if(valid()&&gameFiles.current(context)&&serial===watchSerial&&id===watchCheck){warning.textContent=text;warning.hidden=!text}};
  unwatch=context.files.subscribe?.(check)||(()=>{});queueMicrotask(check);
 }
 async function chooseFolder(){
  if(busy||!valid())return;
  const requested=path.value;
  try{
   const folderPath=await host.storage.pickFolder({signal});
   if(folderPath===null||!valid()||busy||path.value!==requested)return;
   const context=await gameFiles.fileContext();
   if(!valid()||!gameFiles.current(context)||busy||path.value!==requested)return;
   path.value=context.path((folderPath==='/'?'':folderPath)+'/'+context.name(requested.split('/').pop()||'Garden Defense.game.json'));
  }catch(error){say('Could not choose folder: '+(error instanceof Error?error.message:'unknown error'))}
 }

 function setLaunchPath(binding:GameLaunch){
  if(!host.w)return;
  host.w.launchContext=binding;
  host.w.title=binding.path.split('/').pop()+' — Garden Defense';
 }

 async function save(){
  if(busy||!valid())return;
  busy=true;
  const wasDirty=dirty;
  setDirty(true);paused=true;refresh();
  const captured=revision,requested=path.value;
  let committed=false;
  try{
   const text=encodeSave(session);
   const context=await gameFiles.fileContext(),target=context.path(requested);
   if(!target.toLowerCase().endsWith('.game.json'))throw Error('Use a .game.json file name.');
   let expected:string|null=null;
   try{
    const old=context.files.stat?await context.files.stat(target):await context.files.read(target);
    if(!valid()||!gameFiles.current(context))return;
    if(old.status==='conflict')throw Error('Resolve the conflict in Files first.');
    if(target===savedPath&&savedVersion){
     if(old.version!==savedVersion)throw Error('The saved garden changed. Save a copy or reopen it.');
    }else if(!await host.ui.confirm('Replace '+target+'?',{title:'Replace saved garden',confirmLabel:'Replace',cancelLabel:'Cancel',danger:true,signal})){
     say('Save cancelled.');return;
    }
    expected=old.version;
   }catch(error){
    if(!(error instanceof Error)||error.message!=='File not found.')throw error;
    if(target===savedPath&&savedVersion)throw Error('The saved garden was removed. Save a copy or reopen it.');
   }
   if(!valid()||!gameFiles.current(context))return;
   const {result,binding}=await gameFiles.writeCheckpoint(context,target,text,expected);
   if(!valid()||!gameFiles.current(context))return;
   savedPath=target;savedVersion=result.version;
   if(path.value===requested)path.value=target;
   const newer=revision!==captured||encodeSave(session)!==text;
   setDirty(newer||result.status==='conflict');committed=true;
   setLaunchPath(binding);
   watch(context,target,result.version);
   say(result.status==='conflict'?'Checkpoint saved with conflicting copies. Resolve them in Files.':
    newer?'Saved an earlier checkpoint. Newer garden changes are unsaved.':
    gameFiles.temporary?gameFiles.guestSaved:'Garden checkpoint saved to My files; syncing with the server.');
  }catch(error){say('Could not save garden: '+(error instanceof Error?error.message:'unknown error'))}
  finally{if(!committed&&valid()&&revision===captured)setDirty(wasDirty);busy=false}
 }

 async function open(selected?:GameLaunch){
  if(busy||!valid())return;
  busy=true;paused=true;refresh();
  const before=revision,beforeSave=encodeSave(session);
  const unchanged=()=>revision===before&&encodeSave(session)===beforeSave;
  try{
   if(dirty&&!await host.ui.confirm('Open a saved garden and discard current progress?',{title:'Unsaved garden',confirmLabel:'Discard progress',cancelLabel:'Keep garden',danger:true,signal})){
    say('Garden remains paused.');return;
   }
   if(!valid())return;
   if(!unchanged())throw Error('The garden changed while confirming; try again.');
   const choice=selected?.path||await host.storage.pickFile({extensions:['.json'],signal});
   if(!choice||!valid())return;
   const context=await gameFiles.fileContext(),target=context.path(choice);
   const file=await gameFiles.readCheckpoint(context,target,selected);
   const replacement=sessionFromSave(decodeSave(new TextDecoder('utf-8',{fatal:true}).decode(file.data)));
   await file.verify();
   if(!valid()||!gameFiles.current(context))return;
   if(!unchanged())throw Error('The garden changed while opening; try again.');
   session=replacement;paused=true;selectedSite=0;map.value=String(session.mapId);
   savedPath=target;savedVersion=file.version;path.value=target;
   setDirty(false);warning.hidden=true;
   setLaunchPath(file.binding);watch(context,target,file.version);
   say('Garden loaded and paused. Press Resume to play.');refresh();
  }catch(error){say('Could not open garden: '+(error instanceof Error?error.message:'unknown error'))}
  finally{busy=false}
 }


 refresh();draw();watchWindow();
 title();
 if(gameFiles.launch){
  const launch=gameFiles.launch;path.value=launch.path;
  const load=()=>{
   const old=session;
   void open(launch).then(()=>{
   if(!valid())return;
   if(session===old){filePane(title);return}
   showBoard(true);
   if(session.complete)outcome();
   });
  };
  const openWhenConnected=()=>{
   if(disposed||signal.aborted)return;
   if(!element.isConnected){openTimer=window.setTimeout(openWhenConnected,16);return}
   if(valid())void load();
  };
  queueMicrotask(openWhenConnected);
 }
 frame=requestAnimationFrame(loop);
 return {element,dispose(){
  if(disposed)return;
  if(active&&gameFiles.valid())recover();
  disposed=true;busy=true;clearWatch();clearTimeout(autoTimer);clearTimeout(toastTimer);clearTimeout(openTimer);
  cancelAnimationFrame(frame);cleanup();game.dispose();element.replaceChildren();
 }};
}
