// @ts-ignore Node test runner is available without shipping its type declarations.
import {test} from 'node:test';
// @ts-ignore Node built-in
import assert from 'node:assert/strict';
// @ts-ignore Node built-in
import {readFileSync} from 'node:fs';
// @ts-ignore Node built-in
import {stripTypeScriptTypes} from 'node:module';
import {bindGameWorkspace, type GameLaunch} from '../src/view/game-workspace.ts';
import {GardenDefenseSession as Session, encodeSave, decodeSave, sessionFromSave} from '../src/model/garden.ts';

function fixture(guest = true) {
  const user = guest ? 'tab-A' : 'member';
  const state = {
    subject: guest ? null : user as string | null,
    owner:user, identity:{public:{kind:guest ? 'anonymous' : 'registered',sub:user}},
    live:true, stores:[] as string[], versions:[] as (string|null)[],
    file:null as null | {version:string;status:string;data:Uint8Array},
  };
  const controller=new AbortController();
  const context={
    owner:user, storage:guest ? 'temporary' : undefined, valid:()=>state.live,
    name:(s:string)=>s,path:(s:string)=>s,
    files:{
      temporary:guest,
      async read(path:string) {
        if(!state.file)throw Error('File not found.');
        return state.file;
      },
      async write(path:string,data:Uint8Array,expected:string|null) {
        assert.equal(path,'/Tests/Trial.game.json');
        assert.equal(expected,state.file?.version ?? null);
        state.versions.push(expected);
        return state.file={version:'v'+state.versions.length,status:'ok',data};
      },
    },
  };
  const host={
    w:{launchContext:undefined as GameLaunch|undefined},
    signal:controller.signal,session:()=>state.identity,
    ui:{confirm:async()=>true},
    storage:{
      signedInSubject:()=>state.subject,workspaceOwner:()=>state.owner,
      workspaceMirrorContext:async()=>{state.stores.push('guest');return context;},
      mirrorFileContext:async()=>{state.stores.push('account');return context;},
      pickFolder:async()=>'/Tests',pickFile:async()=>'/Tests/Trial.game.json',
    },
  };
  const binding=()=>bindGameWorkspace(host,controller.signal);
  return {controller,host,state,context,binding};
}

test('a missing guest store or a mismatched launch owner never falls back to account Files',async()=>{
  const f=fixture();
  Reflect.deleteProperty(f.host.storage,'workspaceMirrorContext');
  await assert.rejects(f.binding().fileContext(),/unavailable/);
  f.host.w.launchContext={version:1,storage:'temporary',sha256:'0'.repeat(64),owner:'other',path:'/Private.game.json'};
  await assert.rejects(f.binding().fileContext(),/workspace changed/);
  assert.deepEqual(f.state.stores,[]);
});

test('retired, switched and mislabeled workspaces fail closed across an await',async()=>{
  for(const guest of [true,false]) {
    for(const change of [
      (x:ReturnType<typeof fixture>)=>{x.state.identity={...x.state.identity};},
      (x:ReturnType<typeof fixture>)=>{x.state.subject='other';},
      (x:ReturnType<typeof fixture>)=>{x.state.live=false;},
      (x:ReturnType<typeof fixture>)=>{x.controller.abort();},
      (x:ReturnType<typeof fixture>)=>{x.context.owner='other';},
      (x:ReturnType<typeof fixture>)=>{x.context.files.temporary=!guest;},
      (x:ReturnType<typeof fixture>)=>{x.context.storage=guest ? 'account':'temporary';},
    ]) {
      const f=fixture(guest);
      const pending=f.binding().fileContext();
      change(f);
      await assert.rejects(pending,/workspace changed/);
      assert.deepEqual(f.state.stores,[guest?'guest':'account']);
    }
  }
  const f=fixture();
  const bound=f.binding();
  f.state.owner='other';
  assert.equal(bound.valid(),false);
});

// Execute the actual save/open handlers with each game's real snapshots.
// Only the UI, watch subscription and workspace storage are simulated.
const src:string=readFileSync(new URL('../src/view/desktop.ts',import.meta.url),'utf8');
function fragment(start:string,end:string){
  const a=src.indexOf(start),b=src.indexOf(end,a);
  assert.ok(a>0 && b>a);
  return stripTypeScriptTypes(src.slice(a,b));
}
const handlers=new Function('host','gameFiles','session','encodeSave','decodeSave','sessionFromSave',
  `"use strict";
   const {signal}=host, path={value:'/Trial.game.json'}, warning={}, map={};
   let busy=false, revision=0, savedPath=null, savedVersion=null, message='', paused=true, dirty=false;
   let lastSnapshot='', previousLanterns=0, selectedSite=0;
   const valid=gameFiles.valid, tell=text=>{message=text;}, say=tell;
   const setBusy=v=>{busy=v;}, setDirty=v=>{dirty=v;}, watch=()=>{}, refresh=()=>{};
   const setMove=()=>session.setMoveIntent(0);
   ${fragment('async function chooseFolder()', 'refresh();draw();watchWindow();')}
   return {chooseFolder,save,open,current:()=>session,message:()=>message,paused:()=>paused,
     dirty:()=>dirty,edit:()=>{dirty=true;revision++}};
  `);
function view(f:ReturnType<typeof fixture>,initial:Session){
  return handlers(f.host,f.binding(),initial,encodeSave,decodeSave,sessionFromSave);
}
function played(){
  const game=new Session('guest-fixture');
  assert.equal(game.buildTower(0,'rapid'),true);
  game.startWave();
  game.advance(250);
  return game;
}

for(const guest of [true,false]){
  const storage=guest?'temporary':'mirror';
  test(storage+' chooses a folder, saves a changed game, reopens paused and checks versions',async()=>{
    const f=fixture(guest),bound=f.binding();
    assert.equal(bound.saveLabel,guest?'Save to guest Files':'Save to My files');
    assert.equal(bound.openLabel,guest?'Open from guest Files':'Open from My files');
    const initial=played(),app=view(f,initial);
    await app.chooseFolder();
    await app.save();
    assert.deepEqual(f.state.versions,[null]);
    assert.match(app.message(),guest?/Saved in this tab.*Download.*Files/:/syncing with the server/);
    assert.equal(f.host.w.launchContext?.owner,f.state.owner);
    assert.equal(f.host.w.launchContext?.storage,storage);
    assert.match(f.host.w.launchContext?.sha256,/^[a-f0-9]{64}$/);
    const saved=encodeSave(initial);
    assert.equal(new TextDecoder().decode(f.state.file!.data),saved);
    await app.open();
    assert.notEqual(app.current(),initial,app.message());
    assert.equal(app.paused(),true);
    assert.equal(encodeSave(app.current()),saved);
    await app.save();
    assert.deepEqual(f.state.versions,[null,'v1']);
    f.state.file!.version='external';
    await app.save();
    assert.match(app.message(),/changed/);
    const previous=app.current();
    f.state.file!.status='conflict';
    await app.open();
    assert.match(app.message(),/conflict/);
    assert.equal(app.current(),previous);
    f.state.file=null;
    await app.save();
    assert.match(app.message(),/removed/);
    assert.deepEqual(f.state.versions,[null,'v1']);
    assert.deepEqual([...new Set(f.state.stores)],[guest?'guest':'account']);
  });
  test(storage+' preserves edits during save and does not replace a game changed during open',async()=>{
    const f=fixture(guest),app=view(f,played());
    await app.chooseFolder();
    const write=f.context.files.write;
    f.context.files.write=async(...args)=>{app.edit();return write(...args);};
    await app.save();
    assert.equal(app.dirty(),true);
    assert.match(app.message(),/newer/i);
    const read=f.context.files.read,original=app.current();
    f.context.files.read=async p=>{app.edit();return read(p);};
    await app.open();
    assert.equal(app.current(),original);
    assert.match(app.message(),/changed while opening/);
    assert.equal(app.dirty(),true);
  });
  test(storage+' rejects a session switch during overwrite confirmation',async()=>{
    const f=fixture(guest),app=view(f,played());
    await app.chooseFolder();
    f.state.file={version:'v1',status:'ok',data:new Uint8Array()};
    f.host.ui.confirm=async()=>{f.state.identity={...f.state.identity};return true;};
    await app.save();
    assert.deepEqual(f.state.versions,[]);
    assert.equal(f.host.w.launchContext,undefined);
  });
}
for (const guest of [true,false]) {
  const storage=guest?'temporary':'mirror';
  test(storage+' Files launch opens the selected bytes without a picker and rejects stale restores',async()=>{
    const f=fixture(guest);
    const saved=played();
    const data=new TextEncoder().encode(encodeSave(saved));
    const target='/Tests/Trial.game.json';
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
    const launch:GameLaunch={version:1,owner:f.state.owner,path:target,storage,sha256:digest};
    f.host.storage.pickFile=async()=>{throw Error('Unexpected picker');};
    assert.match(src,/if\s*\(gameFiles\.launch\)/);
    assert.match(src,/void open\(launch\)/);
    for(const scenario of ['valid','stale','file changed','owner changed','selection changed','legacy']) {
      f.state.file={version:'v1',status:'ok',data};
      f.host.w.launchContext={...launch};
      if(scenario==='legacy')delete f.host.w.launchContext.sha256;
      if(scenario==='stale')f.host.w.launchContext.sha256='0'.repeat(64);
      const bound=f.binding();
      if(guest && scenario==='legacy'){
        assert.equal(bound.valid(),false);
        continue;
      }
      const fresh=new Session();
      const app=handlers(f.host,bound,fresh,encodeSave,decodeSave,sessionFromSave);
      const original=f.host.w.launchContext;
      const read=f.context.files.read;
      let reads=0;
      f.context.files.read=async p=>{
        assert.equal(p,target);
        const file=await read(p);
        if(++reads===2){
          if(scenario==='file changed')file.version='v2';
          if(scenario==='selection changed')f.host.w.launchContext={...launch};
          if(scenario==='owner changed')f.context.owner='other';
        }
        return file;
      };
      try {
        await app.open(bound.launch);
        if(scenario==='valid' || scenario==='legacy'){
          assert.notEqual(app.current(),fresh,app.message());
          assert.equal(app.paused(),true);
          assert.deepEqual(f.host.w.launchContext,launch);
          assert.equal(reads,2);
          assert.match(app.message(),/loaded and paused/i);
        }else{
          assert.equal(app.current(),fresh);
          assert.match(app.message(),/changed/);
          if(scenario!=='selection changed')assert.equal(f.host.w.launchContext,original);
        }
      } finally {
        f.context.files.read=read;
        f.context.owner=f.state.owner;
      }
    }
    assert.deepEqual([...new Set(f.state.stores)],[guest?'guest':'account']);
  });
  test(storage+' launch bindings reject invalid digests, paths and mismatched storage before access',async()=>{
    const f=fixture(guest);
    const launch:GameLaunch={version:1,owner:f.state.owner,path:'/Trial.game.json',storage,sha256:'f'.repeat(64)};
    for(const patch of [{sha256:'short'},{path:'/../Other.game.json'},{owner:'other'},{storage:guest?'mirror':'temporary'}] as Partial<GameLaunch>[]){
      f.host.w.launchContext={...launch,...patch};
      await assert.rejects(f.binding().fileContext(),/workspace changed/);
    }
    assert.deepEqual(f.state.stores,[]);
  });
}
