import {type Effect,type GardenDefenseSession, KINDS,ROLES,ENEMIES,towerRange,TOWERS,type TowerRole} from '../model/garden.ts';
import {FIELDS,sitesForMap,pathForMap,type Point} from '../model/fields.ts';
import {Rng} from '../model/rng.ts';
import {imageURL} from '../../cabinet.mjs';

type C = CanvasRenderingContext2D;
type Rect = [number,number,number,number];
const art:Rect[]=[
  [50,45,336,372],[448,28,346,390],[856,19,361,399],
  [24,428,364,384],[426,430,394,372],[836,455,400,320],
  [27,842,378,393],[436,824,357,412],[817,822,427,407],
  [48,162,322,205],[402,65,425,303],[831,32,393,344],
  [23,517,340,263],[368,405,494,383],[862,499,377,280],
  [8,862,379,351],[411,849,391,368],[817,851,429,365]
];
const palettes=['#fce88e','#ff5850','#83eeff','#fff664'];
const sprites = ['units','bugs','meadow'].map(name=>{
  const img=new Image();img.src=imageURL(name);return img;
});
function drawItem(c:C,id:number,x:number,y:number,size:number,flip=false) {
  const img=sprites[id<9?0:1], [sx,sy,sw,sh]=art[id];
  const matrix=c.getTransform(),aspect=matrix.a/matrix.d;
  const k=size/Math.max(sw,sh)*Math.min(1.17,1/Math.sqrt(aspect)),w=sw*k,h=sh*k*aspect;
  if(img.naturalWidth){
    c.save();c.translate(x,y);if(flip)c.scale(-1,1);
    c.drawImage(img,sx,sy,sw,sh,-w/2,-h/2,w,h);c.restore();
  } else {
    // Keep the board usable over a slow connection.
    oval(c,x,y,size*.39,size*.33,id<9?'#724120':'#b02d37','#321a0d',3);
    word(c,['A','C','F','S','Home','In','$','HP','P','L','I','M','P','Q','T','','',''][id],x,y,size*.31);
  }
}
export function badge(id:number):HTMLCanvasElement{
  const canvas=document.createElement('canvas');
  canvas.className='gd-art';canvas.width=canvas.height=120;canvas.setAttribute('aria-hidden','true');
  const paint=()=>{const c=canvas.getContext('2d')!;c.clearRect(0,0,120,120);drawItem(c,id,60,60,118)};
  const img=sprites[id<9?0:1];
  if(!img.complete)img.addEventListener('load',paint,{once:true});
  paint();return canvas;
}
function oval(c:C,x:number,y:number,rx:number,ry:number,color:string,edge?:string,width=1){
  if(rx<80){const m=c.getTransform();ry*=Math.sqrt(m.a/m.d);rx*=Math.min(1.14,Math.sqrt(m.d/m.a))}
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function word(c:C,text:string,x:number,y:number,size:number,ink='#fff6dc'){
  c.save();
  const m=c.getTransform();
  c.translate(x,y);c.scale(1,m.a/m.d);
  x=0;y=0;
  c.textAlign='center';c.textBaseline='middle';c.font=size+'px Pip, Trebuchet MS, sans-serif';
  c.lineWidth=4.4;c.lineJoin='round';c.strokeStyle='#382113';c.strokeText(text,x,y);
  c.fillStyle=ink;c.fillText(text,x,y);c.restore();
}
function road(c:C,points:Point[],map:number,rng:Rng){
  const [bright,body,trim]=FIELDS[map].path;
  c.lineCap=c.lineJoin='round';
  const path=new Path2D();
  path.moveTo(-40,points[0].y*100);
  const stones:{x:number;y:number;r:number}[]=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    const ux=dx/d,uy=dy/d;
    for(let j=0;j<d*100;j+=8){
      const x=a.x*100+ux*j,y=a.y*100+uy*j;
      const w=(rng.next()-.5)*6;
      if(j>12 && j<d*100-12)path.lineTo(x+uy*w,y-ux*w);
      if(j<37||j>d*100-37)continue;
      const sign=rng.int(2)?1:-1,r=2+rng.next()*6;
      const offset=sign*(28+rng.next()*8);
      stones.push({x:x+uy*offset,y:y-ux*offset,r});
    }
    path.lineTo(b.x*100,b.y*100);
  }
  for(const [size,color] of [[78,'#36521855'],[69,trim],[62,body],[52,bright]] as const) {
    c.lineWidth=size;c.strokeStyle=color;c.stroke(path);
  }
  c.save();
  for(const {x,y,r} of stones){
    if(r<3)continue;
    oval(c,x+1.8,y+2,r,r*.65,'#3b301b66');
    oval(c,x,y,r,r*.71,rng.int(3)?body:'#bfa172',trim,1);
    oval(c,x-1,y-r*.25,r*.68,r*.32,'#fff2c26e');
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    for(let j=0;j<d*120;j++){
      const t=rng.next(),r=rng.next()*4+.3,w=(rng.next()-.5)*51;
      oval(c,(a.x+dx*t)*100+dy*w/d,(a.y+dy*t)*100-dx*w/d,r,r*.6,rng.int(3)?'#9c591323':'#fff7c656');
    }
  }
  c.restore();
}
function paintField(c:C,map:number){
  const rng=new Rng('hedge-'+map),field=FIELDS[map],sites=sitesForMap(map);
  const [hi,mid,lo]=field.turf;
  const bg=c.createRadialGradient(530,235,80,490,345,627);
  bg.addColorStop(0,hi);bg.addColorStop(.55,mid);bg.addColorStop(1,lo);
  c.fillStyle=bg;c.fillRect(0,50,1000,600);
  if(sprites[2].naturalWidth){
    c.save();
    c.globalAlpha=map===0?.84:.67;
    c.filter=['saturate(.87)','hue-rotate(28deg)','hue-rotate(105deg) brightness(.64)','hue-rotate(-33deg)','hue-rotate(147deg) saturate(.5) brightness(1.18)','hue-rotate(-72deg) saturate(.72) brightness(.81)'][map];
    c.drawImage(sprites[2],0,50,1000,600);
    c.restore();
  }
  for(let i=0;i<340;i++){
    const x=rng.next()*1000,y=rng.next()*600+50;
    c.fillStyle=rng.int(2)?'#fffbd042':'#233e2a38';
    c.beginPath();c.moveTo(x-4,y-8);c.lineTo(x+1,y-2);c.lineTo(x+5,y-8);
    c.lineTo(x+3,y+1);c.lineTo(x-2,y);c.fill();
  }
  road(c,field.trail,map,rng);
  const safe=(x:number,y:number,r:number)=>{
    if(sites.some(a=>Math.hypot(a.x*100-x,a.y*100-y)<56+r))return false;
    return field.trail.every((a,i)=>{
      if(!i)return true;
      const b=field.trail[i-1],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((x/100-a.x)*dx+(y/100-a.y)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(x-100*(a.x+dx*t),y-100*(a.y+dy*t))>41+r;
    });
  };
  for(let i=0;i<80;i++){
    const x=rng.int(1000),y=rng.int(600)+50,s=25+rng.int(65);
    if(!safe(x,y,s*.44))continue;
    oval(c,x+4,y+s*.28,s*.4,s*.11,'#1f290b32');
    drawItem(c,15+rng.int(3),x,y,s,!!rng.int(2));
  }
  const a=field.trail[0],b=field.trail.at(-1)!;
  oval(c,30,a.y*100+20,61,18,'#29190650');
  drawItem(c,5,25,a.y*100-16,123);
  if(map===2||map===5){
    const glow=c.createRadialGradient(100*b.x,100*b.y,0,b.x*100,b.y*100,130);
    glow.addColorStop(0,'#ffd04aee');glow.addColorStop(1,'#ffee7000');c.fillStyle=glow;
    c.fillRect(b.x*100-130,b.y*100-130,260,260);
  }
  oval(c,b.x*100+6,b.y*100+29,76,18,'#29190666');
  drawItem(c,4,b.x*100+12,b.y*100-31,158);
}
export function preview(map:number){
  const el=document.createElement('canvas');el.width=440;el.height=264;el.className='gd-preview';
  const c=el.getContext('2d')!;c.scale(.44,.44);c.translate(0,-50);
  const paint=()=>{paintField(c,map);for(const t of sitesForMap(map))plot(c,t,0,false)};
  for(const img of sprites)if(!img.complete)img.addEventListener('load',paint,{once:true});
  paint();return el;
}
function plot(c:C,t:Point,num:number,selected:boolean){
  const x=t.x*100,y=t.y*100;
  oval(c,x+4,y+9,42,29,'#36221655');
  oval(c,x,y+5,39,29,'#653623','#492615',3);
  oval(c,x,y,39,29,selected?'#f9c750':'#e2a351','#60361d',3);
  oval(c,x,y,32,24,selected?'#ffe17b':'#f8c671','#ffeca8',2);
  oval(c,x,y,25,18,'#b4682518','#99632577',1.5);
  if(num)word(c,String(num),x,y+1,29);
}
type Timed=Effect&{life:number;age:number};
export class Field {
  canvas=document.createElement('canvas');
  private backdrop=document.createElement('canvas');
  private origin=[0,0];
  private bgMap=-1;
  private fx:Timed[]=[];
  private resize:ResizeObserver;
  dirty=true;
  constructor(){
    this.canvas.setAttribute('role','application');
    this.canvas.setAttribute('aria-label','Pip’s garden. Choose a plot with 1 to 8 or the arrow keys. Press space to start or pause.');
    this.canvas.tabIndex=0;
    this.resize=new ResizeObserver(()=>this.invalidate());
    this.resize.observe(this.canvas);
    for(const img of sprites)if(!img.complete)img.addEventListener('load',this.invalidate,{once:true});
    document.fonts?.ready.then(this.invalidate);
  }
  private invalidate=()=>{this.dirty=true;this.bgMap=-1};
  setPosition(x:number,y:number){this.origin=[x,y];this.invalidate()}
  dispose(){
    this.resize.disconnect();
    for(const img of sprites)img.removeEventListener('load',this.invalidate);
    this.canvas.width=this.backdrop.width=0;
  }
  reset(){this.fx=[];this.invalidate()}
  effect(e:Effect){
    if(this.fx.length>90)this.fx.shift();
    const life=({pop:660,hit:122,leak:870,bolt:165,shot:126,boom:370,chill:500,sun:640,rain:620,summon:220})[e.type];
    this.fx.push({...e,age:0,life});
  }
  draw(g:GardenDefenseSession,selected:number,time:number,delta:number,still:boolean,contrast:boolean,hover:TowerRole|null) {
    const canvas=this.canvas;
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return;
    const width=Math.min(4000,Math.round(rect.width*Math.min(4,window.devicePixelRatio||1))),height=Math.round(width*rect.height/rect.width);
    const k=width/1000;
    if(width!==canvas.width||height!==canvas.height||this.bgMap!==g.mapId){
      canvas.width=this.backdrop.width=width;canvas.height=this.backdrop.height=height;
      const ctx=this.backdrop.getContext('2d')!;
      ctx.scale(k,height/600);ctx.translate(this.origin[0],this.origin[1]);
      paintField(ctx,g.mapId);
      this.bgMap=g.mapId;
    }
    const c=canvas.getContext('2d')!;
    c.setTransform(1,0,0,1,0,0);c.drawImage(this.backdrop,0,0);
    c.scale(k,height/600);c.translate(this.origin[0],this.origin[1]);
    const sites=sitesForMap(g.mapId),path=pathForMap(g.mapId);
    const s=sites[selected],tower=g.towers.find(t=>t.site===selected);
    const wind=still?0:time/1000;
    if(!g.waveActive&&!g.complete){
      let offset=0;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)*100;
        for(let j=(wind*42+12000-offset)%120;j<len;j+=120){
          const x=a.x*100+j*dx*100/len,y=a.y*100+j*dy*100/len;
          if(x<102||Math.hypot(x-path.at(-1)!.x*100,y-path.at(-1)!.y*100)<72)continue;
          c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
          c.beginPath();c.moveTo(-6,-10);c.lineTo(5,0);c.lineTo(-6,10);
          c.strokeStyle=contrast?'#402802':'#98602ca3';c.lineCap='round';c.lineWidth=6;c.stroke();c.restore();
        }
        offset+=len;
      }
    }
    if(!g.complete&&(tower||!g.waveActive||hover)){
      const r=(tower?towerRange(tower):TOWERS[hover??'rapid'].range)*100;
      c.setLineDash([10,6]);oval(c,s.x*100,s.y*100,r,r,'#f3ffac21',contrast?'#fff':'#fff6c5cd',3);c.setLineDash([]);
    }
    for(let i=0;i<sites.length;i++){
      const t=sites[i],x=t.x*100,y=t.y*100,h=g.towers.find(t=>t.site===i);
      if(i===selected&&!g.complete){
        const size=53+3*Math.sin(4*wind);
        oval(c,x,y+1,size,size*.78,'#fff58780','#fff4b1',6);
        oval(c,x,y+1,size+4,size*.78+4,'#0000','#753e1a',2.5);
      }
      if(!h)plot(c,t,i+1,i===selected);
      else{
        oval(c,x+5,y+21,43,18,'#38230962');
        const kick=this.fx.find(e=>e.type==='shot'&&t.x===e.x&&t.y===e.y);
        const dir=!!(kick?.target && kick.target.x<t.x);
        const dy=kick&&!still?Math.sin(kick.age/kick.life*Math.PI)*5:0;
        const size=78+8*h.level;
        drawItem(c,ROLES.indexOf(h.role),x,y-13-dy,size,dir);
        for(let n=0;n<h.level;n++){
          const dx=(n-(h.level-1)/2)*16;
          oval(c,x+dx,y+26,7.5,7.5,h.mastery==='craft'?'#85fbff':'#ffde42','#5b3411',2.6);
          oval(c,x+dx-1,y+24,3,2.5,'#fffbc1');
        }
        if(contrast)word(c,String(i+1),x-30,y+9,25);
      }
    }
    for(const e of g.enemies){
      const fly=e.kind==='moth',big=e.kind==='queen',id=KINDS.indexOf(e.kind);
      const x=e.x*100,ground=e.y*100;
      const size=[50,71,59,62,108,74][id],y=ground-(fly?28:9)-(still?0:Math.abs(Math.sin(wind*(fly?6:11)+e.id))*(fly?11:5));
      oval(c,x+3,ground+10,size*.41,fly?6:10,'#4a240c62');
      if(e.slowMs||g.freezeMs)oval(c,x,y,size*.53,size*.42,'#7fffff80','#cdfcff',3);
      drawItem(c,id+9,x,y,size);
      const health=Math.max(0,Math.min(1,e.hp/(e.maxHp??ENEMIES[e.kind].hp)));
      const w=size*.84,hy=y-size*.41-10;
      c.fillStyle='#2c1611';c.fillRect(x-w/2-2,hy-2,w+4,10);
      c.fillStyle=health>.55?'#a6f356':health>.22?'#ffd64f':'#ff7749';c.fillRect(x-w/2,hy,w*health,6);
    }
    for(const p of g.projectiles){
      const index=p.splash?1:p.slow?2:p.spark?3:0;
      const x=p.x*100,y=p.y*100,r=p.splash?10:7;
      oval(c,x,y,r,r,palettes[index],'#632d18',2);
      oval(c,x-2,y-2,3,3,'#fff');
    }
    if(g.leaf){
      const x=g.leaf.x*100,y=g.leaf.y*100;
      const f=still?0:Math.sin(wind*6);
      c.save();
      c.shadowBlur=16;c.shadowColor='#fff8a8';
      oval(c,x,y,34+f*2,34+f*2,'#ffe881bd','#fffab3',3);
      c.shadowBlur=0;
      drawItem(c,6,x,y,52+f*4);
      c.beginPath();c.arc(x,y,36,-Math.PI/2,-Math.PI/2+Math.PI*2*g.leaf.life/4100);
      c.lineWidth=5;c.strokeStyle='#774323';c.stroke();
      c.restore();
    }
    if(g.freezeMs>0){c.fillStyle='#6fccfe34';c.fillRect(0,50,1000,600)}
    for(const e of this.fx) {
      e.age+=delta;
      const f=Math.min(1,e.age/e.life),x=e.x*100,y=e.y*100;
      c.save();c.globalAlpha=1-f;
      if(e.type==='pop'||e.type==='leak'){
        const leak=e.type==='leak';
        word(c,(leak?'−':'+')+e.value,x,y-31-(still?0:f*50),leak?42:29,leak?'#ff9280':'#fff876');
      }
      if(!still){
        if(e.type==='boom'||e.type==='chill'||e.type==='sun'||e.type==='rain'){
          const warm=e.type==='boom'||e.type==='sun';
          const radius=(e.value??6)*100*f;
          oval(c,x,y,radius,radius,warm?'#fb78045b':'#47b9f961',warm?'#fff889':'#d0f9ff',6);
        }
        if(e.type==='hit'||e.type==='boom'||e.type==='pop'){
          for(let n=0;n<7;n++){
            const a=n*6.283/7+e.y,dist=15+f*(e.type==='boom'?100:32);
            oval(c,x+dist*Math.cos(a),y+dist*Math.sin(a)+f*f*13,4,4,n%2?'#fff8a7':'#ffd94d');
          }
        }
        if((e.type==='bolt'||e.role==='spark')&&e.target){
          c.beginPath();c.moveTo(x,y);
          for(let j=1;j<=8;j++)c.lineTo(x+(e.target.x*100-x)*j/8,y+(e.target.y*100-y)*j/8+(j<8?j%2?8:-8:0));
          c.lineWidth=9;c.strokeStyle='#ffaf23';c.stroke();c.lineWidth=4;c.strokeStyle='#ffffea';c.stroke();
        }
      }
      c.restore();
    }
    this.fx=this.fx.filter(e=>e.age<e.life);
    if(!still)for(let i=0;i<14;i++){
      const x=(i*171+wind*10)%1020,y=95+((i*43+Math.sin(wind+i)*21)%539);
      oval(c,x,y,3,3,'rgba(255,250,153,'+(.45+.4*Math.sin(wind*2+i))+')');
    }
    this.dirty=false;
  }
}
