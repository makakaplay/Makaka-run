import '@fontsource/barlow-condensed/latin-900-italic.css';
import '@fontsource-variable/manrope';
import './style.css';
import { ADVENTURES, EXTRAS, MODES, SKINS, WORLDS } from './content.ts';
import type { Mode, WorldId } from './content.ts';
import { BOOSTS, hash } from './course.ts';
import type { Boost } from './course.ts';
import { Run } from './run.ts';
import type { Move } from './run.ts';
import { Sound } from './audio.ts';
import { View } from './view.ts';
import { home, hud, overlay, syncHud } from './ui.ts';
import type { Panel } from './ui.ts';
import { buySkin, claimMission, dailyKey, dailySeed, finishRun, levelOf, loadSave, MISSIONS, parseSave, persist, refreshDay } from './save.ts';
import type { Settings } from './save.ts';

type InstallEvent = Event & { prompt():Promise<void>; userChoice:Promise<{outcome:string}> };
type Screen = 'menu' | 'running' | 'paused' | 'ending' | 'results';
const STEP = 1/120;
const CRASH_DURATION = 1.48;
const app = document.querySelector<HTMLDivElement>('#app')!;
const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const live = document.querySelector<HTMLDivElement>('#announce')!;
const textControls = 'Влево и вправо — смена полосы. Вверх — прыжок. Вниз — подкат или быстрое снижение. Стрелки, WASD и свайпы.';

function boot(view:View) {
  let save = loadSave();
  const sound = new Sound(save.settings);
  let panel:Panel|undefined;
  let screen:Screen='menu';
  let mode:Mode='classic';
  let world:WorldId='jungle';
  let shownWorld:WorldId='jungle';
  let activeWorld:WorldId='jungle';
  let run:Run|undefined;
  let day=dailyKey();
  let skinIndex=0;
  let record=false;
  let xp=0;
  let finalized=false;
  let install:InstallEvent|undefined;
  let cinematic=0;
  let hudAt=0;
  let footAt=0;
  let accumulator=0;
  let frameId=0;
  let lastTime=performance.now();
  let toastTimer=0;
  let resizeQueued=false;
  let pointer: {id:number;x:number;y:number;lastX:number;fired:boolean}|undefined;

  const safariApp = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & {standalone?:boolean}).standalone;
  const webkitApp=app as HTMLElement & {webkitRequestFullscreen?:()=>Promise<void>};
  const webkitDoc=document as Document & {webkitExitFullscreen?:()=>Promise<void>;webkitFullscreenElement?:Element};

  function toast(message:string) {
    live.textContent=message;
    clearTimeout(toastTimer);
    toastTimer=window.setTimeout(()=>{live.textContent='';},3400);
  }

  function store() {
    if(!persist(save)) toast('Браузер не разрешил запись профиля. Экспортируй файл, чтобы сохранить прогресс.');
  }

  function switchWorld(id:WorldId) {
    if(shownWorld!==id) { view.setWorld(id);shownWorld=id; }
    sound.setWorld(id);
  }

  function equipped() { return SKINS.find(skin=>skin.id===save.skin)??SKINS[0]; }
  function menuWorld() { return mode==='daily'?'jungle':mode==='adventure'?ADVENTURES[save.adventure]?.world??world:world; }

  function renderUi(focus = false) {
    app.classList.toggle('running',screen!=='menu');
    app.classList.toggle('ending',screen==='ending');
    app.classList.toggle('crash-results',screen==='results'&&run?.reason==='crash');
    app.classList.toggle('motion-effects',save.settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(screen!=='running') app.classList.remove('boosting');
    const panelHtml=panel?overlay(panel,{save,mode,world,run,skinIndex,finalized,record,xp,
      availableFullscreen:!!(document.fullscreenEnabled||webkitApp.webkitRequestFullscreen),
      canInstall:!standalone()&&(!!install||safariApp)}):'';
    if(screen==='menu') {
      ui.innerHTML=`<div class="base-ui" ${panel?'inert':''}>${home(save,mode,menuWorld())}</div>${panelHtml}`;
    } else {
      ui.innerHTML=`<div class="base-ui" ${panel?'inert':''}>${hud(activeWorld,run!.mode)}</div>${panelHtml}`;
      syncHud(run!,save.settings.fps,view.fps);
    }
    if(focus&&panel) ui.querySelector<HTMLElement>('.panel-header .icon-button')?.focus({preventScroll:true});
  }

  function finalize() {
    if(!run||finalized) return;
    finalized=true;
    const result=finishRun(save,{mode:run.mode,score:run.score,bananas:run.bananas,distance:run.distance,tricks:run.tricks,
      gold:run.gold,world:activeWorld,day,completed:run.reason==='win'});
    record=result.record;
    xp=result.xp;
    store();
  }

  function begin() {
    if(screen==='results') finalize();
    if(screen==='menu') void sound.unlock();
    day=dailyKey();
    refreshDay(save,day);
    if(mode==='adventure'&&save.adventure>=ADVENTURES.length) {
      toast('Все испытания пройдены. Выбери другой режим.');
      panel='modes';renderUi(true);return;
    }
    const stage=mode==='adventure'?ADVENTURES[save.adventure]:undefined;
    activeWorld=mode==='daily'?'jungle':stage?.world??world;
    switchWorld(activeWorld);
    view.setSkin(equipped());
    view.reset();
    const seed=mode==='daily'?dailySeed(day):stage?hash('adventure/'+save.adventure):crypto.getRandomValues(new Uint32Array(1))[0];
    run=new Run(mode,seed,mode==='daily'?{}:{...save.upgrades},WORLDS[activeWorld].hazards,stage);
    screen='running';panel=undefined;record=false;finalized=false;xp=0;cinematic=0;hudAt=0;footAt=0;
    accumulator=0;lastTime=performance.now();
    sound.pause(false);
    renderUi();
  }

  function end() {
    if(!run) return;
    const crash=run.reason==='crash';
    record=Math.floor(run.score)>save.records[run.mode];
    const eligible=run.reason==='crash'&&run.mode!=='hardcore'&&run.mode!=='daily'&&!run.continued&&save.wallet>=65;
    if(!eligible) finalize();
    cinematic=crash&&save.settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches ? CRASH_DURATION : 0;
    view.setResult(record||run.reason==='win'||save.enabled.includes('celebration')?'record':'lose');
    if(cinematic>0){screen='ending';renderUi();}
    else showResults();
  }

  function showResults() {
    if(!run) return;
    screen='results';panel='results';
    if(record&&run.reason!=='crash'){view.event('record',run,false);sound.effect('record');}
    renderUi(true);
  }

  function toHome() {
    if(run&&(screen==='results'||run.elapsed>2)) finalize();
    screen='menu';panel=undefined;run=undefined;
    switchWorld(menuWorld());
    view.reset();view.resetAngle();view.setSkin(equipped());
    sound.pause(false);
    renderUi();
  }

  function pause() {
    if(screen!=='running') return;
    screen='paused';panel='pause';pointer=undefined;
    sound.pause(true);
    renderUi(true);
  }

  function resume() {
    if(screen!=='paused') return;
    screen='running';panel=undefined;lastTime=performance.now();accumulator=0;
    void sound.unlock();sound.pause(false);
    renderUi();
  }

  function tryContinue() {
    if(screen!=='results'||finalized||!run||save.wallet<65||!run.continueRun()) return;
    save.wallet-=65;store();
    screen='running';panel=undefined;cinematic=0;accumulator=0;lastTime=performance.now();
    sound.pause(false);
    renderUi();
  }

  function close() {
    if(!panel) return;
    const previous=panel;
    panel=undefined;
    view.resetAngle();
    if(previous==='skins') view.setSkin(equipped());
    renderUi();
    ui.querySelector<HTMLElement>(`button[data-action="${previous}"]`)?.focus({preventScroll:true});
  }

  function refreshPanel() {
    const previous=ui.querySelector('.panel-body')?.scrollTop??0;
    const focused=(document.activeElement as HTMLElement|null)?.dataset.action;
    renderUi();
    const body=ui.querySelector('.panel-body');
    if(body) body.scrollTop=previous;
    if(focused) [...ui.querySelectorAll<HTMLButtonElement>('button[data-action]')]
      .find(button=>button.dataset.action===focused)?.focus({preventScroll:true});
  }

  async function fullscreen() {
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else if(webkitDoc.webkitFullscreenElement) await webkitDoc.webkitExitFullscreen?.();
      else if(app.requestFullscreen) await app.requestFullscreen();
      else await webkitApp.webkitRequestFullscreen?.();
    } catch { toast('Полноэкранный режим недоступен в этом окне.'); }
  }

  function exportSave() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(save,null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download='makaka-run-'+dailyKey()+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function action(value:string) {
    const split=value.indexOf(':');
    const type=split<0?value:value.slice(0,split);
    const id=split<0?'':value.slice(split+1);
    switch(type){
      case 'play': begin(); break;
      case 'home': toHome(); break;
      case 'pause': pause(); break;
      case 'resume': resume(); break;
      case 'continue': tryContinue(); break;
      case 'close': close(); break;
      case 'controls': toast(textControls); break;
      case 'fullscreen': void fullscreen(); break;
      case 'export': exportSave(); break;
      case 'import': ui.querySelector<HTMLInputElement>('#save-file')?.click(); break;
      case 'install':
        if(install){
          const prompt=install;install=undefined;
          void prompt.prompt().then(()=>prompt.userChoice).then(()=>refreshPanel()).catch(()=>toast('Установка недоступна в этом окне.'));
        } else toast('В Safari открой «Поделиться» → «На экран Домой».');
        break;
      case 'mode':
        if(Object.hasOwn(MODES,id)) { mode=id as Mode;switchWorld(menuWorld());close(); }
        break;
      case 'world':
        if(Object.hasOwn(WORLDS,id)&&levelOf(save.xp)>=WORLDS[id as WorldId].unlock) {
          world=id as WorldId;
          if(mode==='daily'||mode==='adventure') mode='classic';
          switchWorld(world);close();
        }
        break;
      case 'skin-next': case 'skin-prev':
        skinIndex=(skinIndex+(type==='skin-next'?1:-1)+SKINS.length)%SKINS.length;
        view.setSkin(SKINS[skinIndex]);refreshPanel();break;
      case 'skin-buy':
        if(buySkin(save,SKINS[skinIndex].id)) {
          view.setSkin(equipped());store();refreshPanel();toast('Образ выбран');
        }
        break;
      case 'upgrade': {
        const boost=id as Boost;
        if(!BOOSTS.includes(boost)) break;
        const stage=save.upgrades[boost]??0;
        const cost=90+stage*85;
        if(stage<3&&save.wallet>=cost) {
          save.wallet-=cost;save.upgrades[boost]=stage+1;store();refreshPanel();
        }
        break;
      }
      case 'extra': {
        const extra=EXTRAS.find(item=>item.id===id);
        if(!extra) break;
        if(!save.extras.includes(id)){
          if(save.wallet<extra.cost) break;
          save.wallet-=extra.cost;save.extras.push(id);
        }
        if(save.enabled.includes(id)) save.enabled=save.enabled.filter(item=>item!==id);
        else save.enabled.push(id);
        store();refreshPanel();break;
      }
      case 'claim': {
        const mission=MISSIONS.find(item=>item.id===id);
        refreshDay(save);
        if(mission&&claimMission(save,mission)){store();refreshPanel();toast('Награда получена');}
        break;
      }
      case 'modes': case 'worlds': case 'skins': case 'upgrades': case 'missions': case 'stats': case 'settings':
        panel=type;
        refreshDay(save);
        if(type==='skins') {
          skinIndex=SKINS.findIndex(skin=>skin.id===save.skin);
          if(skinIndex<0) skinIndex=0;
          view.setSkin(SKINS[skinIndex]);
        }
        renderUi(true);break;
    }
  }

  ui.addEventListener('click',event=>{
    const target=(event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
    if(target&&!target.disabled) { void sound.unlock();action(target.dataset.action!); }
    else if((event.target as HTMLElement).classList.contains('panel-backdrop')&&screen==='menu') close();
  });

  ui.addEventListener('input',event=>{
    const target=event.target as HTMLInputElement;
    const key=target.dataset.setting as keyof Settings|undefined;
    if(!key) return;
    const config=save.settings;
    if(key==='quality') {
      config.quality=target.value as Settings['quality'];
      view.setSettings(config);
    } else if(key==='music'||key==='effects'||key==='sensitivity') {
      config[key]=+target.value;
    } else config[key]=target.checked;
    sound.setSettings(config);
    store();
  });

  ui.addEventListener('change',event=>{
    const input=event.target as HTMLInputElement;
    if(input.id!=='save-file'||!input.files?.[0]) return;
    const file=input.files[0];
    if(file.size>512_000){toast('Файл сохранения слишком большой.');return;}
    void file.text().then(text=>{
      const imported=parseSave(text);
      if(!window.confirm('Заменить текущий игровой профиль данными из файла?')) return;
      save=imported;refreshDay(save);
      if(levelOf(save.xp)<WORLDS[world].unlock) world='jungle';
      switchWorld(menuWorld());
      view.setSettings(save.settings);view.setSkin(equipped());sound.setSettings(save.settings);
      store();refreshPanel();toast('Профиль импортирован');
    }).catch(error=>toast(error instanceof SyntaxError?'Файл не содержит сохранение MAKAKA RUN.':error.message));
  });

  const keys:Record<string,Move>={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'slide',KeyS:'slide'};
  window.addEventListener('keydown',event=>{
    if(event.altKey||event.metaKey||event.ctrlKey) return;
    if(event.code==='Escape') {
      if(screen==='running') pause();
      else if(screen==='paused') resume();
      else if(screen==='ending') showResults();
      else if(screen==='results') toHome();
      else close();
      return;
    }
    if(panel&&event.key==='Tab') {
      const candidates=[...ui.querySelectorAll<HTMLElement>('.panel button:not(:disabled), .panel input:not([hidden]), .panel select')];
      if(!candidates.length) return;
      const current=candidates.indexOf(document.activeElement as HTMLElement);
      if(event.shiftKey&&current<=0){event.preventDefault();candidates.at(-1)?.focus();}
      if(!event.shiftKey&&(current===candidates.length-1||current===-1)){event.preventDefault();candidates[0].focus();}
      return;
    }
    if(screen==='running'&&keys[event.code]) {
      event.preventDefault();
      if(!event.repeat) run?.input(keys[event.code]);
    } else if(!panel&&screen==='menu'&&event.code==='Enter'&&document.activeElement?.tagName!=='BUTTON') {
      event.preventDefault();begin();
    } else if(screen==='running'&&event.code==='KeyP'&&!event.repeat) pause();
  });
  canvas.addEventListener('pointerdown',event=>{
    if((screen!=='running'&&panel!=='skins')||!event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,fired:false};
  });
  function gesture(event:PointerEvent) {
    if(!pointer||pointer.id!==event.pointerId) return;
    if(panel==='skins'){
      view.spin(event.clientX-pointer.lastX);pointer.lastX=event.clientX;return;
    }
    if(pointer.fired||screen!=='running') return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))<39-save.settings.sensitivity*22) return;
    const move:Move=Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'slide':'jump';
    run?.input(move);
    pointer.fired=true;
  }
  canvas.addEventListener('pointermove',gesture);
  canvas.addEventListener('pointerup',event=>{gesture(event);pointer=undefined;});
  canvas.addEventListener('pointercancel',()=>{pointer=undefined;});
  canvas.addEventListener('contextmenu',event=>event.preventDefault());
  document.addEventListener('gesturestart',event=>event.preventDefault(),{passive:false});
  document.addEventListener('gesturechange',event=>event.preventDefault(),{passive:false});

  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();install=event as InstallEvent;
    if(panel==='settings') refreshPanel();
  });
  window.addEventListener('appinstalled',()=>{install=undefined;if(panel==='settings') refreshPanel();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {
      pause();sound.pause(true);cancelAnimationFrame(frameId);frameId=0;
    } else {
      if(screen!=='paused') sound.pause(false);
      lastTime=performance.now();if(!frameId) frameId=requestAnimationFrame(loop);
    }
  });
  window.addEventListener('pagehide',()=>{if(screen==='ending'||screen==='results') finalize();});
  window.addEventListener('pageshow',event=>{if(event.persisted&&screen==='results') renderUi();});
  new ResizeObserver(()=>{
    if(resizeQueued) return;
    resizeQueued=true;
    requestAnimationFrame(()=>{resizeQueued=false;view.resize();});
  }).observe(canvas);
  canvas.addEventListener('webglcontextlost',()=>{pause();toast('Графический контекст потерян. После восстановления можно продолжить.');});
  canvas.addEventListener('webglcontextrestored',()=>view.resize());

  function loop(now:number) {
    frameId=0;
    const realDelta=Math.max(0,(now-lastTime)/1000);
    const visualDelta=Math.min(.08,realDelta);
    lastTime=now;
    if(run&&screen==='running') {
      app.classList.toggle('boosting',!!run.effects.rush&&save.settings.motion);
      accumulator+=Math.min(.18,realDelta);
      while(accumulator>=STEP&&!run.over) {run.tick(STEP);accumulator-=STEP;}
      for(const event of run.events) {
        view.event(event,run,save.enabled.includes('jump'));sound.effect(event);
        if(event==='hit'&&save.settings.vibration) navigator.vibrate?.(42);
      }
      run.events.length=0;
      footAt-=visualDelta;
      if(footAt<=0&&run.height-run.shadowHeight<.06&&!run.slide) {sound.foot();footAt=.29-(run.speed-14)*.0035;}
      hudAt-=visualDelta;
      if(hudAt<=0){syncHud(run,save.settings.fps,view.fps);hudAt=.067;}
      if(run.over) end();
    }
    if(screen!=='paused'){
      if(screen==='ending'){
        cinematic=Math.max(0,cinematic-realDelta);
        if(cinematic===0) showResults();
      }
      const crash=run?.reason==='crash';
      const camera=crash&&save.settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches
        ? screen==='ending'?1-cinematic/CRASH_DURATION:1 : undefined;
      view.render(screen==='ending'?visualDelta*.58:visualDelta,run,screen==='menu'||screen==='results'&&!crash,save.enabled.includes('trail'),realDelta,camera);
    }
    sound.step();
    if(!document.hidden) frameId=requestAnimationFrame(loop);
  }

  refreshDay(save);
  view.setSkin(equipped());
  renderUi();
  sound.pause(false);
  frameId=requestAnimationFrame(loop);
}

try {
  const profile=loadSave();
  boot(new View(canvas,profile.settings));
} catch(error) {
  console.error(error);
  ui.innerHTML='<div class="loading"><img src="'+import.meta.env.BASE_URL+'mark.svg" alt=""><strong>MAKAKA RUN</strong><span>Для игры нужен браузер с WebGL 2 и включённым видеоускорением.</span></div>';
}

if(import.meta.env.PROD&&'serviceWorker' in navigator && !('Capacitor' in window)) {
  window.addEventListener('load',()=>void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(error=>console.warn('Offline installation failed:',error)));
}
