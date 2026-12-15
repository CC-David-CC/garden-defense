// @ts-ignore Node built-in, no production dependency
import {test} from 'node:test';
// @ts-ignore Node built-in
import assert from 'node:assert/strict';
// @ts-ignore Node built-in
import {readFileSync} from 'node:fs';
// @ts-ignore Node built-in
import {stripTypeScriptTypes} from 'node:module';
import {sitesForMap} from '../src/model/garden.ts';

test('Garden reserves both control rows and sizes its board inside each window',()=>{
  const css:string=readFileSync(new URL('../style.css', import.meta.url),'utf8');
  assert.doesNotMatch(css,/\.garden-app\s*{[^}]*\bheight:\s*100%/);
  assert.match(css,/\.garden-view\s*{[^}]*grid-template-rows:\s*auto minmax\(180px, 1fr\) auto;/);
  assert.match(css,/@container \(max-width: 730px\)/);
  assert.match(css,/\.garden-stage-wrap canvas\s*{[^}]*100cqh \* 5 \/ 3/);
  assert.match(css,/\.garden-side\s*{[^}]*overflow: auto/);
  assert.doesNotMatch(css,/min-height:\s*(480|800)px/);
});

test('all eight sites accept pointer input after resizing, letterbox margins do not',()=>{
  const source:string=readFileSync(new URL('../src/view/desktop.ts',import.meta.url),'utf8');
  assert.ok(source.includes('setPosition(0,-BOARD_TOP)'));
  for(const site of sitesForMap(0)){
    const center=(site.y-0.5)*60;
    assert.ok(center-16>=0 && center+16<=360);
  }
  const start=source.indexOf('const boardClick=');
  const end=source.indexOf('stageWrap.addEventListener', start);
  const units=source.match(/const VIEW_WIDTH=[^;]+;/)?.[0];
  assert.ok(start>0 && end>start && units);
  const click=new Function('game','session','sitesForMap','selectSite',
    '"use strict";'+units+stripTypeScriptTypes(source.slice(start,end))+';return boardClick;');
  for(const width of [300,629,1008,2020]){
    const left=23, top=87, height=width*3/5;
    const canvas={getBoundingClientRect:()=>({left,top,width,height,right:left+width,bottom:top+height})};
    const selected:number[]=[];
    const pointer=click({canvas},{mapId:0},sitesForMap,(i:number)=>selected.push(i));
    for(const site of sitesForMap(0)){
      pointer({clientX:left+width*site.x/10,clientY:top+height*(site.y-0.5)/6});
    }
    assert.deepEqual(selected,[0,1,2,3,4,5,6,7]);
    pointer({clientX:left+width*0.8,clientY:top+height+1});
    assert.equal(selected.length,8);
  }
});
