import { ADVENTURES, EXTRAS, MODES, SKINS, WORLDS } from './content.ts';
import type { Mode, WorldId } from './content.ts';
import { BOOSTS, hash } from './course.ts';
import type { Boost } from './course.ts';

export const SAVE_KEY = 'makaka-run:profile';
export const QUALITIES = ['auto', 'low', 'medium', 'high', 'ultra'] as const;
export type Quality = typeof QUALITIES[number];
export type Settings = { music: number; effects: number; sensitivity: number; mute: boolean; vibration: boolean; quality: Quality; motion: boolean; fps: boolean };
export type Tally = { runs: number; distance: number; bananas: number; tricks: number; gold: number };
export type Save = {
  version: 2; wallet: number; xp: number; skin: string; owned: string[];
  upgrades: Partial<Record<Boost, number>>; records: Record<Mode, number>; stats: Record<Mode, Tally>;
  worlds: Partial<Record<WorldId, number>>; settings: Settings; dailyRecords: Record<string, number>;
  day: string; today: Tally; claimed: string[]; adventure: number; extras: string[]; enabled: string[];
};
export type Result = { mode: Mode; score: number; bananas: number; distance: number; tricks: number; gold: number; world: WorldId; day: string; completed: boolean };
type Mission = { id: string; name: string; stat: keyof Tally; target: number; reward: number; daily?: boolean };

export const defaultSettings: Settings = { music: .46, effects: .72, sensitivity: .55, mute: false, vibration: true, quality: 'auto', motion: true, fps: false };
export const modeIds = Object.keys(MODES) as Mode[];
const emptyTally = (): Tally => ({ runs: 0, distance: 0, bananas: 0, tricks: 0, gold: 0 });
export const dailyKey = (date = new Date()) => date.toISOString().slice(0, 10);
export const dailySeed = (day: string) => hash('makaka-daily/v1/' + day);
export const levelOf = (xp: number) => 1 + Math.floor(Math.sqrt(xp / 120));
export const nextLevelXp = (level: number) => level ** 2 * 120;

export function freshSave(): Save {
  return {
    version: 2, wallet: 0, xp: 0, skin: 'classic', owned: ['classic'], upgrades: {},
    records: Object.fromEntries(modeIds.map(id => [id, 0])) as Record<Mode, number>,
    stats: Object.fromEntries(modeIds.map(id => [id, emptyTally()])) as Record<Mode, Tally>,
    worlds: {}, settings: { ...defaultSettings }, dailyRecords: {},
    day: dailyKey(), today: emptyTally(), claimed: [], adventure: 0, extras: [], enabled: [],
  };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
const integer = (value: unknown, max = 1e9) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;
const strList = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 200) : [];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function tally(value: unknown): Tally {
  const data = record(value);
  return { runs: integer(data.runs), distance: integer(data.distance), bananas: integer(data.bananas), tricks: integer(data.tricks), gold: integer(data.gold) };
}

export function parseSave(json: string): Save {
  if (json.length > 512_000) throw new Error('Файл сохранения слишком большой.');
  const data = record(JSON.parse(json));
  if (data.version !== 1 && data.version !== 2) throw new Error('Версия сохранения не поддерживается.');
  const wallet = data.version === 1 ? data.wallet ?? data.bananas : data.wallet;
  if (wallet !== undefined && (typeof wallet !== 'number' || !Number.isFinite(wallet))) throw new Error('Неверный баланс в сохранении.');
  const save = freshSave();
  save.wallet = integer(wallet);
  save.xp = integer(data.xp);
  save.owned = [...new Set(['classic', ...strList(data.owned ?? data.skins).filter(id => SKINS.some(s => s.id === id))])];
  if (typeof data.skin === 'string' && save.owned.includes(data.skin)) save.skin = data.skin;
  for (const id of modeIds) {
    save.records[id] = integer(record(data.records)[id]);
    save.stats[id] = tally(record(data.stats)[id]);
  }
  if (data.version === 1 && !save.records.classic) save.records.classic = integer(data.best);
  for (const id of BOOSTS) save.upgrades[id] = integer(record(data.upgrades)[id], 3);
  for (const id of Object.keys(WORLDS) as WorldId[]) save.worlds[id] = integer(record(data.worlds)[id]);
  const settings = record(data.settings);
  const fraction = (key: 'music' | 'effects' | 'sensitivity') => {
    const value = settings[key];
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : defaultSettings[key];
  };
  save.settings.music = fraction('music');
  save.settings.effects = fraction('effects');
  save.settings.sensitivity = fraction('sensitivity');
  for (const key of ['mute', 'vibration', 'motion', 'fps'] as const) {
    const value = settings[key];
    if (typeof value === 'boolean') save.settings[key] = value;
  }
  if (QUALITIES.includes(settings.quality as Quality)) save.settings.quality = settings.quality as Quality;
  save.dailyRecords = Object.fromEntries(Object.entries(record(data.dailyRecords))
    .filter(([id]) => datePattern.test(id)).sort(([a], [b]) => a.localeCompare(b)).slice(-60)
    .map(([id, value]) => [id, integer(value)]));
  save.claimed = strList(data.claimed);
  if (typeof data.day === 'string' && datePattern.test(data.day)) {
    save.day = data.day;
    save.today = tally(data.today);
  }
  save.adventure = integer(data.adventure, ADVENTURES.length);
  save.extras = strList(data.extras).filter(id => EXTRAS.some(extra => extra.id === id));
  save.enabled = strList(data.enabled).filter(id => save.extras.includes(id));
  return save;
}

export function loadSave() {
  try {
    const json = localStorage.getItem(SAVE_KEY);
    return json ? parseSave(json) : freshSave();
  } catch { return freshSave(); }
}

export function persist(save: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch { return false; }
}

function add(t: Tally, result: Result) {
  t.runs++;
  t.distance += Math.floor(result.distance);
  t.bananas += result.bananas;
  t.tricks += result.tricks;
  t.gold += result.gold;
}

export function refreshDay(save: Save, date = dailyKey()) {
  if (date <= save.day) return;
  save.day = date;
  save.today = emptyTally();
  save.claimed = save.claimed.filter(id => !id.startsWith('day:'));
}

export function finishRun(save: Save, result: Result) {
  refreshDay(save, result.day);
  const score = Math.floor(result.score);
  const record = score > save.records[result.mode];
  save.records[result.mode] = Math.max(save.records[result.mode], score);
  if (result.mode === 'daily') {
    save.dailyRecords[result.day] = Math.max(save.dailyRecords[result.day] ?? 0, score);
    const dates = Object.keys(save.dailyRecords).sort();
    for (const date of dates.slice(0, -60)) delete save.dailyRecords[date];
  }
  add(save.stats[result.mode], result);
  if (result.day === save.day) add(save.today, result);
  save.worlds[result.world] = Math.max(save.worlds[result.world] ?? 0, score);
  save.wallet += result.bananas;
  const xp = Math.floor(result.distance / 11 + result.bananas / 2 + result.tricks * 2 + result.gold * 6);
  const adventure = result.mode === 'adventure' && result.completed && save.adventure < ADVENTURES.length;
  if (adventure) {
    save.wallet += 45 + save.adventure * 20;
    save.adventure++;
  }
  save.xp += xp + (adventure ? 45 : 0);
  return { record, xp: xp + (adventure ? 45 : 0), adventure };
}

export function buySkin(save: Save, id: string) {
  const skin = SKINS.find(item => item.id === id);
  if (!skin) return false;
  if (!save.owned.includes(id)) {
    if (save.wallet < skin.cost) return false;
    save.wallet -= skin.cost;
    save.owned.push(id);
  }
  save.skin = id;
  return true;
}

export function totals(save: Save): Tally {
  const sum = emptyTally();
  for (const stats of Object.values(save.stats)) {
    for (const key of Object.keys(sum) as (keyof Tally)[]) sum[key] += stats[key];
  }
  return sum;
}

export const MISSIONS: readonly Mission[] = [
  { id: 'day:distance', name: 'Полтора километра', stat: 'distance', target: 1500, reward: 40, daily: true },
  { id: 'day:bananas', name: 'Фруктовая корзина', stat: 'bananas', target: 65, reward: 35, daily: true },
  { id: 'day:tricks', name: 'Ловкие лапы', stat: 'tricks', target: 12, reward: 40, daily: true },
  { id: 'runs', name: 'Первые шаги', stat: 'runs', target: 5, reward: 45 },
  { id: 'marathon', name: 'Марафонец', stat: 'distance', target: 10000, reward: 130 },
  { id: 'tricks', name: 'Мастер паркура', stat: 'tricks', target: 80, reward: 150 },
  { id: 'gold', name: 'Охотник за золотом', stat: 'gold', target: 10, reward: 190 },
];

export function claimMission(save: Save, mission: Mission) {
  const tally = mission.daily ? save.today : totals(save);
  if (save.claimed.includes(mission.id) || tally[mission.stat] < mission.target) return false;
  save.claimed.push(mission.id);
  save.wallet += mission.reward;
  save.xp += Math.ceil(mission.reward / 2);
  return true;
}
