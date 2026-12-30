import {Mixer} from '../../cabinet.mjs';
import type {Effect} from '../model/garden.ts';

// Short wood, seed, ice and shell sounds share a voice budget at 2x.
export class GardenSound extends Mixer {
  private last=new Map<string,number>();
  foley(e:Effect) {
    const t=performance.now(), key=e.role??e.type;
    if(t-(this.last.get(key)??-1000)<(e.type==='hit'?110:58))return;
    this.last.set(key,t);
    const s=(e.x-5)*.115,f=.95+Math.random()*.10;
    switch(e.type){
      case 'shot':
        if(e.role==='rapid')this.voice(500*f,115,.12,.10,'triangle',0,s);
        if(e.role==='slow')this.voice(1760*f,1340,.26,.048,'sine',0,s);
        if(e.role==='splash'){this.voice(220,52,.2,.19,'sine',0,s);this.voice(600,80,.14,.32,'noise',0,s)}
        if(e.role==='spark')this.voice(1940*f,260,.115,.048,'sawtooth',0,s);
        break;
      case 'pop':this.voice(390*f,920,.085,.076,'sine',0,s);this.voice(1100,300,.10,.13,'noise',.02,s);break;
      case 'hit':this.voice(700*f,460,.04,.085,'noise',0,s);break;
      case 'boom':this.voice(1000*f,125,.28,.48,'noise',0,s);this.voice(95,42,.25,.12,'sine',0,s);break;
      case 'leak':this.voice(295,86,.45,.20,'triangle',0,s);this.voice(150,65,.28,.17,'triangle',.19,s);break;
      case 'sun':case 'rain':
        this.voice(130,3100,1,.63,'noise');this.voice(e.type==='sun'?220:1300,e.type==='sun'?1580:155,.75,.115,'triangle');break;
    }
  }
  build(up=false){
    this.voice(211,83,.12,.35,'noise');
    this.voice(490,420,.14,.17,'triangle');
    this.voice(up?1370:760,up?1210:680,.31,.15,'sine',.055);
  }
  start(boss:boolean){
    this.voice(boss?193:350,boss?78:526,.55,.145,'triangle');
    this.voice(560,120,.31,.34,'noise',.08);
  }
  result(won:boolean){
    this.voice(3800,260,.62,.33,'noise');
    this.voice(won?521:280,won?1050:82,.56,.16,'triangle');
    if(won)this.voice(1640,1570,.63,.1,'sine',.19);
  }
}
