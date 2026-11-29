import { ADVENTURES, EXTRAS, MODES, POWERS, SKINS, WORLDS } from './content.ts';
import type { Mode, WorldId } from './content.ts';
import { BOOSTS } from './course.ts';
import { icon } from './icons.ts';
import { MISSIONS, QUALITIES, dailyKey, levelOf, modeIds, nextLevelXp, totals } from './save.ts';
import type { Save } from './save.ts';
import type { Run } from './run.ts';

export type Panel = 'modes' | 'worlds' | 'skins' | 'upgrades' | 'missions' | 'stats' | 'settings' | 'pause' | 'results';
const numberFormat = new Intl.NumberFormat('ru-RU');
export const number = (value:number) => numberFormat.format(Math.floor(value));
const tag = (text:string) => `<span class="tag">${text}</span>`;
const coin = (amount:number) => `<span class="coin">${icon('banana',17)} ${number(amount)}</span>`;
const markUrl = import.meta.env.BASE_URL + 'mark.svg';
const worldIds = Object.keys(WORLDS) as WorldId[];
const tones:Record<WorldId,string> = {jungle:'#b8d777',city:'#f2ab83',frost:'#a4d6ee',egypt:'#f4ce85',neon:'#c78df0',volcano:'#ff986d'};

function button(label:string, action:string, symbol?:string, variant='secondary', disabled=false) {
  return `<button type="button" class="button ${variant}" data-action="${action}" ${disabled?'disabled':''}>${symbol?icon(symbol):''}<span>${label}</span></button>`;
}
function iconButton(label:string, action:string, symbol:string) {
  return `<button type="button" class="icon-button" data-action="${action}" aria-label="${label}" title="${label}">${icon(symbol)}</button>`;
}

export function home(save:Save, mode:Mode, worldId:WorldId) {
  const world=WORLDS[worldId];
  const level=levelOf(save.xp);
  const previous=level>1?nextLevelXp(level-1):0;
  const progress=(save.xp-previous)/(nextLevelXp(level)-previous);
  return `
    <header class="topbar">
      <div class="brand"><img src="${markUrl}" alt=""><span>MAKAKA<span class="brand-accent">PLAY</span></span></div>
      <div class="top-right">
        <div class="level" title="${number(save.xp)} XP"><span class="level-badge">${icon('star',17)}</span><span><b>Уровень ${level}</b><span class="progress"><i style="width:${progress*100}%"></i></span></span></div>
        <div class="wallet" aria-label="Баланс">${coin(save.wallet)}</div>
        ${iconButton('Настройки','settings','settings')}
      </div>
    </header>
    <main class="home-main">
      <button class="location" type="button" data-action="worlds"><span class="location-icon">${icon(world.icon,18)}</span><span>${world.name}</span>${icon('right',15)}</button>
      <h1><span>MAKAKA</span><em>RUN<span class="period">.</span></em></h1>
      <p class="home-description">Выбери тропу. Перепрыгни ловушку.<br> Забери бананы.</p>
      <div class="launch-box">
        <button class="start" type="button" data-action="play"><span class="start-icon">${icon('play',25)}</span><span>Начать забег</span>${icon('arrow',22)}</button>
        <button class="mode-link" type="button" data-action="modes">${icon(MODES[mode].icon,18)}<span>${MODES[mode].name}</span>${icon('down',15)}</button>
      </div>
    </main>
    <aside class="scene-label"><span class="scene-dot"></span><span><b>${world.title}</b><small>${world.pursuer}</small></span></aside>
    <nav class="dock" aria-label="Разделы игры">
      ${[['Миры','worlds','globe'],['Гардероб','skins','shirt'],['Бонусы','upgrades','bolt'],['Задания','missions','target'],['Рекорды','stats','trophy']].map(([label,action,symbol])=>button(label,action,symbol,'dock-button')).join('')}
    </nav>
    <div class="key-guide" aria-label="Управление">${icon('moves',16)} <span>Смена полосы</span> ${icon('up',16)} <span>Прыжок</span> ${icon('down',16)} <span>Подкат</span></div>`;
}

export function hud(world:WorldId, mode:Mode) {
  return `<div class="hud-top"><div class="hud-score"><span>ОЧКИ</span><b id="run-score">0</b><span id="run-distance">0 м</span></div>
    <div class="hud-middle"><span class="tag">${WORLDS[world].name} / ${MODES[mode].en}</span><div id="objective"></div></div>
    <div class="hud-wallet"><span class="coin">${icon('banana',21)}<b id="run-bananas">0</b></span>${iconButton('Пауза','pause','pause')}</div></div>
    <div class="hud-effects" id="run-effects"></div>
    <div id="prompt" class="run-prompt"></div>
    <div class="hud-bottom"><span id="run-fps"></span><span id="run-combo"></span><span id="run-speed"></span></div>`;
}

export function syncHud(run:Run, showFps:boolean, fps:number) {
  const put = (id:string,value:string) => { const element=document.getElementById(id);if(element&&element.textContent!==value) element.textContent=value; };
  put('run-score',number(run.score));
  put('run-distance',number(run.distance)+' м');
  put('run-bananas',number(run.bananas));
  put('run-fps',showFps?`${fps} FPS`:'');
  put('run-combo',run.combo?`КОМБО ${run.combo} · ×${run.multiplier.toLocaleString('ru-RU')}`:'');
  put('run-speed',Math.round(run.speed*3.6)+' км/ч');
  if(run.mode==='time'){
    const remaining=Math.max(0,Math.ceil(120-run.elapsed));
    put('objective',`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`);
  } else if(run.objective) {
    put('objective',`${number(run.distance)} / ${number(run.objective.distance)} м${run.objective.gold?` · Золото ${run.gold}/${run.objective.gold}`:''}`);
  }
  const vine=run.routes.find(route=>route.kind==='vine'&&route.start-run.distance<20&&route.end>run.distance);
  put('prompt',run.chase>0?'ПРЕСЛЕДОВАТЕЛЬ БЛИЗКО':run.onDeck?'ПАРКУР · ПРЫЖОК ДАЛЬШЕ':vine?'ЛИАНА · ПРЫЖОК':run.elapsed<5?'Стрелки, WASD или свайпы':'');
  const effects=Object.entries(run.effects).map(([id,time])=>{
    const power=POWERS[id as keyof typeof POWERS];
    return `<span class="effect" style="--effect:${power.tint}" title="${power.desc}">${icon(power.icon,19)} <span>${power.name}</span> <b>${Math.ceil(time)} с</b></span>`;
  }).join('');
  const effectsNode=document.getElementById('run-effects');
  if(effectsNode&&effectsNode.dataset.html!==effects){effectsNode.dataset.html=effects;effectsNode.innerHTML=effects;}
}

const sectionTitle:Record<Panel,string> = {
  modes:'Игровые режимы',worlds:'Миры',skins:'Гардероб',upgrades:'Улучшения',missions:'Задания и достижения',
  stats:'Рекорды',settings:'Настройки',pause:'Пауза',results:'Итоги забега',
};

export type PanelContext = { save:Save; mode:Mode; world:WorldId; run?:Run; skinIndex:number; finalized:boolean; record:boolean; xp:number; availableFullscreen:boolean; canInstall:boolean };

function modes(ctx:PanelContext) {
  return `<div class="cards">${modeIds.map(id=>{
    const mode=MODES[id];
    const extra=id==='daily'?` · ${dailyKey()} UTC`:id==='adventure'?` · ${Math.min(ctx.save.adventure,6)} / 6`:'';
    return `<button class="choice ${id===ctx.mode?'chosen':''}" type="button" data-action="mode:${id}">
      <span class="choice-icon">${icon(mode.icon)}</span><span><b>${mode.name}</b><small>${mode.description}</small><small class="choice-meta">${mode.en}${extra}</small></span>${icon(id===ctx.mode?'check':'right',19)}</button>`;
  }).join('')}</div>`;
}

function worlds(ctx:PanelContext) {
  return `<div class="cards world-cards">${worldIds.map(id=>{
    const world=WORLDS[id];
    const locked=levelOf(ctx.save.xp)<world.unlock;
    return `<button class="choice world-choice ${id===ctx.world?'chosen':''}" style="--tone:${tones[id]}" type="button" data-action="world:${id}" ${locked?'disabled':''}>
      <span class="choice-icon">${icon(world.icon,24)}</span><span><b>${world.name}</b><small>${world.description}</small><small class="choice-meta">${locked?`Откроется на уровне ${world.unlock}`:world.pursuer}</small></span>${icon(locked?'lock':id===ctx.world?'check':'right',18)}</button>`;
  }).join('')}</div>`;
}

function skins(ctx:PanelContext) {
  const skin=SKINS[ctx.skinIndex], has=ctx.save.owned.includes(skin.id);
  return `<div class="skin-focus">
    ${iconButton('Предыдущий костюм','skin-prev','left')}
    <div><span class="choice-meta">${ctx.skinIndex+1} / ${SKINS.length} ОБРАЗОВ</span><h3>${skin.name}</h3><span>${skin.id===ctx.save.skin?'Выбран':has?'В коллекции':coin(skin.cost)}</span></div>
    ${iconButton('Следующий костюм','skin-next','right')}
    </div>
    ${button(skin.id===ctx.save.skin?'Выбран':has?'Надеть':'Купить и надеть','skin-buy',has?'check':'banana','primary wide',skin.id===ctx.save.skin||!has&&ctx.save.wallet<skin.cost)}
    <div class="gallery-help">${icon('rotate',18)} Проведи по персонажу, чтобы повернуть его</div>
    <h3 class="subhead">Эффекты</h3>
    <div class="items">${EXTRAS.map(extra=>{
      const owned=ctx.save.extras.includes(extra.id), enabled=ctx.save.enabled.includes(extra.id);
      return `<div class="item"><span class="choice-icon">${icon(extra.icon)}</span><span><b>${extra.name}</b><small>${extra.desc}</small></span>${button(owned?enabled?'Вкл.':'Выкл.':number(extra.cost),'extra:'+extra.id,owned?enabled?'check':undefined:'banana','compact',!owned&&ctx.save.wallet<extra.cost)}</div>`;
    }).join('')}</div>`;
}

function upgrades(ctx:PanelContext) {
  return `<div class="items">${BOOSTS.map(id=>{
    const power=POWERS[id], stage=ctx.save.upgrades[id]??0,cost=90+stage*85;
    return `<div class="item"><span class="choice-icon" style="color:${power.tint}">${icon(power.icon)}</span><span><b>${power.name}</b><small>${power.desc} · ${power.time+stage*2} с</small><span class="pips">${[0,1,2].map(n=>`<i class="${n<stage?'filled':''}"></i>`).join('')}</span></span>${button(stage===3?'Макс.':number(cost),'upgrade:'+id,stage===3?'check':'banana','compact',stage===3||ctx.save.wallet<cost)}</div>`;
  }).join('')}</div>`;
}

function missions(ctx:PanelContext) {
  const total=totals(ctx.save);
  return `<h3 class="subhead">Сегодня · ${dailyKey()} UTC</h3>${list(true)}<h3 class="subhead">Долгосрочные достижения</h3>${list(false)}`;
  function list(daily:boolean){
    return `<div class="items">${MISSIONS.filter(m=>!!m.daily===daily).map(m=>{
      const value=(daily?ctx.save.today:total)[m.stat];
      const claimed=ctx.save.claimed.includes(m.id);
      return `<div class="item"><span class="choice-icon">${icon(daily?'target':'trophy')}</span><span><b>${m.name}</b><small>${number(Math.min(m.target,value))} / ${number(m.target)}</small><span class="progress"><i style="width:${Math.min(100,value/m.target*100)}%"></i></span></span>
      ${button(claimed?'Получено':number(m.reward),'claim:'+m.id,claimed?'check':'banana','compact',claimed||value<m.target)}</div>`;
    }).join('')}</div>`;
  }
}

function stats(ctx:PanelContext) {
  const data=totals(ctx.save);
  return `<div class="result-grid"><div><span>Забеги</span><b>${number(data.runs)}</b></div><div><span>Дистанция</span><b>${number(data.distance)} м</b></div><div><span>Золото</span><b>${number(data.gold)}</b></div></div>
  <div class="items">${modeIds.map(id=>`<div class="item"><span class="choice-icon">${icon(MODES[id].icon)}</span><span><b>${MODES[id].name}</b><small>${number(ctx.save.stats[id].runs)} заб. · ${number(ctx.save.stats[id].distance)} м${id==='daily'?` · Сегодня ${number(ctx.save.dailyRecords[dailyKey()]??0)}`:''}</small></span><strong>${number(ctx.save.records[id])}</strong></div>`).join('')}</div>
  <h3 class="subhead">По мирам</h3><div class="items">${worldIds.map(id=>`<div class="item"><span class="choice-icon">${icon(WORLDS[id].icon)}</span><span><b>${WORLDS[id].name}</b></span><strong>${number(ctx.save.worlds[id]??0)}</strong></div>`).join('')}</div>`;
}

function settings(ctx:PanelContext) {
  const settings=ctx.save.settings;
  const slider=(label:string,key:'music'|'effects'|'sensitivity')=>`<label class="setting"><span>${label}</span><input type="range" data-setting="${key}" min="0" max="1" step=".05" value="${settings[key]}"></label>`;
  const toggle=(label:string,key:'mute'|'vibration'|'motion'|'fps')=>`<label class="setting"><span>${label}</span><input type="checkbox" data-setting="${key}" ${settings[key]?'checked':''}></label>`;
  return `<div class="settings-list">${slider('Музыка','music')}${slider('Эффекты','effects')}${slider('Чувствительность свайпа','sensitivity')}
    ${toggle('Без звука','mute')}${toggle('Вибрация','vibration')}${toggle('Эффекты движения','motion')}${toggle('Показывать FPS','fps')}
    <label class="setting"><span>Графика</span><select data-setting="quality">${QUALITIES.map(id=>`<option value="${id}" ${id===settings.quality?'selected':''}>${id.toUpperCase()}</option>`).join('')}</select></label>
    </div><div class="panel-actions">
    ${ctx.availableFullscreen?button('Полный экран','fullscreen','expand'):''}
    ${ctx.canInstall?button('Установить игру','install','down'):''}
    ${button('Экспорт профиля','export','down')}${button('Импорт профиля','import','up')}<input type="file" accept="application/json,.json" id="save-file" hidden>
    </div>`;
}

function results(ctx:PanelContext) {
  const run=ctx.run!;
  const canContinue=run.reason==='crash'&&!run.continued&&run.mode!=='hardcore'&&run.mode!=='daily'&&!ctx.finalized;
  const kicker=run.reason==='win'?'Испытание пройдено':run.reason==='time'?'Время вышло':ctx.record?'Новый рекорд':'Забег завершён';
  return `<div class="result-kicker">${icon(run.reason==='crash'?'flag':'trophy',22)} ${kicker}</div>
    <div class="result-score">${number(run.score)} <span>очков</span></div>
    <div class="result-grid"><div><span>Дистанция</span><b>${number(run.distance)} м</b></div><div><span>Бананы</span><b>${number(run.bananas)}</b></div>
      <div><span>МАКС. КОМБО</span><b>${number(run.bestCombo)}</b></div></div>
    ${ctx.finalized?`<p class="result-note">+${ctx.xp} XP · прогресс сохранён</p>`:''}
    <div class="panel-actions">${button('Играть снова','play','reset','primary')}${button('В меню','home','left')}
    ${canContinue?button('Продолжить за 65','continue','banana','wide',ctx.save.wallet<65):''}</div>`;
}

export function overlay(panel:Panel, ctx:PanelContext) {
  let content='';
  if(panel==='modes') content=modes(ctx);
  if(panel==='worlds') content=worlds(ctx);
  if(panel==='skins') content=skins(ctx);
  if(panel==='upgrades') content=upgrades(ctx);
  if(panel==='missions') content=missions(ctx);
  if(panel==='stats') content=stats(ctx);
  if(panel==='settings') content=settings(ctx);
  if(panel==='results') content=results(ctx);
  if(panel==='pause') content=`<p>Забег приостановлен.</p><div class="panel-actions">${button('Продолжить','resume','play','primary')}${button('В меню','home','left')}${button('Правила','controls','moves')}</div>`;
  const close = panel==='pause'?'resume':panel==='results'?'home':'close';
  return `<div class="panel-backdrop ${panel==='skins'?'gallery':''}">
    <section class="panel panel-${panel}" role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <header class="panel-header"><div>${tag('MAKAKA RUN')}<h2 id="panel-title">${sectionTitle[panel]}</h2></div>${iconButton('Закрыть',close,'close')}</header>
      <div class="panel-body">${content}</div>
    </section>
  </div>`;
}
