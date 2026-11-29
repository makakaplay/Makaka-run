import type { Boost, Hazard } from './course.ts';

export const MODES = {
  classic: { name: 'Классика', en: 'CLASSIC', description: 'Бесконечный забег с погоней и растущей скоростью.', icon: 'bolt' },
  relax: { name: 'Релакс', en: 'RELAX', description: 'Исследуй маршруты и собирай бананы. Столкновения не завершают забег.', icon: 'leaf' },
  hardcore: { name: 'Хардкор', en: 'HARDCORE', description: 'Больше препятствий, выше скорость. Одно столкновение завершает забег.', icon: 'flame' },
  time: { name: 'На время', en: 'TIME ATTACK', description: 'Набери как можно больше очков за 120 секунд.', icon: 'timer' },
  adventure: { name: 'Приключение', en: 'ADVENTURE', description: 'Последовательность испытаний с финишем и отдельными наградами.', icon: 'flag' },
  daily: { name: 'Забег дня', en: 'DAILY CHALLENGE', description: 'Каждый день UTC — новая трасса JUNGLE, одинаковая для всех игроков.', icon: 'calendar' },
} as const;
export type Mode = keyof typeof MODES;

export type World = {
  name: string; title: string; description: string; unlock: number; icon: string;
  sky: number; fog: number; ground: number; path: number; edge: number; accent: number;
  ambient: number; sun: number; pursuer: string; hazards: Hazard[]; music: number[];
};
export const WORLDS = {
  jungle: { name: 'JUNGLE', title: 'Затерянные джунгли', description: 'Каменные руины, подвесные мосты и тайные тропы под густой кроной.', unlock: 1, icon: 'leaf', sky: 0x79ad86, fog: 0x477856, ground: 0x173830, path: 0x9b743f, edge: 0xb78d4a, accent: 0xcda556, ambient: 0x9ed3ad, sun: 0xffddb0, pursuer: 'Храмовый страж', hazards: ['log','wall','gate','gap'], music: [0,3,5,7,10] },
  city: { name: 'CITY', title: 'Городские крыши', description: 'Рынки, стройки и транспорт среди башен из тёплого кирпича.', unlock: 2, icon: 'city', sky: 0xecaa82, fog: 0xb78578, ground: 0x403b4b, path: 0x756776, edge: 0xc88b66, accent: 0xffba66, ambient: 0xa3b6df, sun: 0xffccb3, pursuer: 'Курьерский дрон', hazards: ['wall','wall','gate','gap'], music: [0,2,5,7,9] },
  frost: { name: 'FROST', title: 'Ледяной перевал', description: 'Горные мосты, снежные вихри и пещеры из голубого льда.', unlock: 3, icon: 'snow', sky: 0xadc9e3, fog: 0x89abc7, ground: 0x95bacb, path: 0x8eacbd, edge: 0xccedf3, accent: 0x9ae6f5, ambient: 0xbbd6ff, sun: 0xe5faff, pursuer: 'Снежный голем', hazards: ['gap','log','log','wall'], music: [0,2,4,7,11] },
  egypt: { name: 'EGYPT', title: 'Долина пирамид', description: 'Песчаные бури скрывают сфинксов, обелиски и сокровища.', unlock: 4, icon: 'sun', sky: 0xf0c78d, fog: 0xd59b63, ground: 0xab774a, path: 0xc5955f, edge: 0xeac47e, accent: 0xf6c65b, ambient: 0xffdaab, sun: 0xffe1ab, pursuer: 'Золотой скарабей', hazards: ['gate','gate','gap','wall'], music: [0,1,4,5,7] },
  neon: { name: 'NEON', title: 'Неоновый сектор', description: 'Светящиеся платформы, роботы и энергетические барьеры.', unlock: 5, icon: 'bolt', sky: 0x242653, fog: 0x332452, ground: 0x171732, path: 0x353053, edge: 0x8948a2, accent: 0x6af7ef, ambient: 0x958bd8, sun: 0xe892ff, pursuer: 'Робот-патрульный', hazards: ['wall','gate','gate','gap'], music: [0,3,7,10,12] },
  volcano: { name: 'VOLCANO', title: 'Огненный остров', description: 'Трещины с лавой, базальтовые скалы и мосты над пропастью.', unlock: 6, icon: 'flame', sky: 0x7a5156, fog: 0x794737, ground: 0x382926, path: 0x655151, edge: 0xaf6552, accent: 0xff8147, ambient: 0xbf8581, sun: 0xffa46c, pursuer: 'Базальтовый зверь', hazards: ['gap','gap','log','wall'], music: [0,1,3,7,8] },
} satisfies Record<string, World>;
export type WorldId = keyof typeof WORLDS;

export const SKINS = [
  { id: 'classic', name: 'Classic', cost: 0, fur: 0xa9572b, trim: 0xfcb51d, prop: 'scarf' },
  { id: 'explorer', name: 'Explorer', cost: 110, fur: 0xa65c38, trim: 0x9ca858, prop: 'hat' },
  { id: 'ninja', name: 'Ninja', cost: 185, fur: 0x33313c, trim: 0xd94258, prop: 'band' },
  { id: 'astronaut', name: 'Astronaut', cost: 225, fur: 0x9f633e, trim: 0xe6edf1, prop: 'helmet' },
  { id: 'pharaoh', name: 'Pharaoh', cost: 260, fur: 0x9c4b2b, trim: 0x359ab6, prop: 'crown' },
  { id: 'cyber', name: 'Cyber Monkey', cost: 300, fur: 0x3d405a, trim: 0x63fbde, prop: 'visor' },
  { id: 'golden', name: 'Golden Monkey', cost: 370, fur: 0xeaa027, trim: 0xffdc65, prop: 'crown' },
  { id: 'pirate', name: 'Pirate', cost: 215, fur: 0x6d3729, trim: 0xe83b45, prop: 'patch' },
  { id: 'samurai', name: 'Samurai', cost: 320, fur: 0x663f4b, trim: 0xc54835, prop: 'helmet' },
  { id: 'snow', name: 'Snow Monkey', cost: 265, fur: 0xddc2ad, trim: 0x79cff3, prop: 'scarf' },
  { id: 'lava', name: 'Lava Monkey', cost: 350, fur: 0x4a3537, trim: 0xff672c, prop: 'visor' },
  { id: 'king', name: 'King Monkey', cost: 520, fur: 0x99482a, trim: 0xffd04c, prop: 'crown' },
] as const;
export type Skin = typeof SKINS[number];

export const POWERS: Record<Boost, { name: string; desc: string; tint: string; icon: string; time: number }> = {
  magnet: {name:'Banana Magnet',desc:'Притягивает бананы со всех полос',tint:'#77e7ee',icon:'magnet',time:8},
  rush: {name:'Banana Rush',desc:'Ускоряет и защищает от препятствий',tint:'#ffa35c',icon:'bolt',time:6},
  shield: {name:'Golden Shield',desc:'Поглощает одно столкновение',tint:'#ffd454',icon:'shield',time:15},
  spring: {name:'Super Jump',desc:'Увеличивает высоту прыжка',tint:'#9de98a',icon:'up',time:10},
  double: {name:'Double Score',desc:'Удваивает начисляемые очки',tint:'#cf99f4',icon:'star',time:10},
  wings: {name:'Jungle Wings',desc:'Поднимает над препятствиями',tint:'#7abff3',icon:'wing',time:7},
  fever: {name:'Banana Fever',desc:'Утраивает ценность бананов',tint:'#ffc259',icon:'banana',time:9},
};

export const ADVENTURES = [
  { world: 'jungle', distance: 650, gold: 0, name: 'Тропа стража' },
  { world: 'city', distance: 850, gold: 0, name: 'Высотный транзит' },
  { world: 'frost', distance: 950, gold: 0, name: 'Сквозь метель' },
  { world: 'egypt', distance: 1100, gold: 1, name: 'Золото пустыни' },
  { world: 'neon', distance: 1250, gold: 1, name: 'Световой маршрут' },
  { world: 'volcano', distance: 1500, gold: 1, name: 'Огненный финиш' },
] as const;

export const EXTRAS = [
  {id:'trail', name:'Искры', desc:'Золотой след во время забега', cost:130, icon:'star'},
  {id:'jump', name:'Пыльца', desc:'Светящиеся кольца при прыжке', cost:160, icon:'up'},
  {id:'celebration', name:'Победитель', desc:'Особая анимация на экране результата', cost:195, icon:'flag'},
] as const;
