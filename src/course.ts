export type Lane = 0 | 1 | 2;
export type Hazard = 'open' | 'wall' | 'log' | 'gate' | 'gap' | 'barrel' | 'beam' | 'pillar';
export type Boost = 'magnet' | 'rush' | 'shield' | 'spring' | 'double' | 'wings' | 'fever';
export type PathKind = 'roof' | 'vine' | 'cache';
export type Branch = { start: number; end: number; lane: Lane; kind: PathKind };
export const DECKS = {
  crate: { height: .95, length: 4.8, width: 1.93 },
  terrace: { height: 1.8, length: 5.4, width: 2.02 },
} as const;
export type Deck = { at: number; lane: Lane; kind: keyof typeof DECKS };
export type Item = { lane: Lane; at: number; y: number; kind: 'banana' | 'gold' | Boost; taken: boolean };
export type Row = {
  at: number;
  cells: [Hazard, Hazard, Hazard];
  safe: Lane;
  items: Item[];
  route: Branch | null;
  checked: boolean;
  decks?: Deck[];
};

export const LANES = [0, 1, 2] as const;
export const BOOSTS = ['magnet', 'rush', 'shield', 'spring', 'double', 'wings', 'fever'] as const;
export const MAX_SPEED = 38;
export const LANE_WIDTH = 2.5;
export const laneX = (lane: number) => (lane - 1) * LANE_WIDTH;

export function random32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(text: string) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function laneHeight(at: number, x: number, routes: readonly Branch[]) {
  let y = 0;
  for (const route of routes) {
    if (at <= route.start || at >= route.end || route.kind !== 'roof') continue;
    const across = ease(1 - Math.abs(x - laneX(route.lane)) / 1.15);
    const ramp = ease(Math.min(at - route.start, route.end - at) / 9);
    y = Math.max(y, 1.75 * across * ramp);
  }
  return y;
}

type CheckRow = Pick<Row, 'at' | 'cells'>;
export function requiredMove(hazard:Hazard) {
  switch(hazard){
    case 'open': return 'none';
    case 'wall': case 'pillar': return 'avoid';
    case 'gate': case 'beam': return 'slide';
    case 'gap': case 'log': case 'barrel': return 'jump';
  }
}

export function reachable(row: CheckRow, previous?: CheckRow & Pick<Row, 'safe'>) {
  return LANES.filter(lane => {
    const hazard = row.cells[lane];
    if (requiredMove(hazard) === 'avoid') return false;
    const time = previous ? (row.at - previous.at) / MAX_SPEED : row.at / MAX_SPEED;
    const entry = previous?.safe ?? 1;
    const reaction = .23 + .20 * Math.abs(entry - lane);
    const recovery = previous && previous.cells[entry] !== 'open' ? .20 : 0;
    const action = hazard === 'open' ? 0 : .22;
    return time >= reaction + recovery + action;
  });
}

const HAZARDS: readonly Hazard[] = ['wall', 'log', 'gate', 'gap'];

export class Course {
  private readonly rng: () => number;
  private previous?: Row;
  private count = 0;
  private readonly hard: boolean;
  private readonly preferred: readonly Hazard[];

  constructor(seed: number, hard = false, preferred: readonly Hazard[] = HAZARDS) {
    this.rng = random32(seed);
    this.hard = hard;
    this.preferred = preferred;
  }

  next(): Row {
    const index = this.count++;
    const last = this.previous;
    const intensity = Math.min(1, index / 62 + (this.hard ? .36 : 0));
    const zone = index > 0 && index % 5 === 0;
    // Leave more distance after a jump so Super Jump can land before the next input.
    const previousMove = last ? requiredMove(last.cells[last.safe]) : 'none';
    const spacing = previousMove === 'jump' ? 40 : zone ? 38 : previousMove === 'slide' ? 36 : this.hard ? 28 : 30;
    const at = last ? last.at + spacing - intensity * 2 + Math.floor(this.rng() * 4) : 27 + Math.floor(this.rng() * 5);
    const previousLane = last?.safe ?? 1;
    const neighbors = LANES.filter(lane => Math.abs(lane - previousLane) <= 1);
    const safe = neighbors[Math.floor(this.rng() * neighbors.length)];
    const cells: Row['cells'] = ['open', 'open', 'open'];
    const actions = ['log', 'gate', 'gap', 'barrel', 'beam'] as const;
    const extra = ['barrel', 'beam', 'pillar'] as const;
    if (index > 1 && this.rng() < .46 + intensity * .35) cells[safe] = actions[Math.floor(this.rng() * actions.length)];
    for (const lane of LANES) {
      if (lane === safe || this.rng() < .054 - intensity * .032) continue;
      const pool = index > 1 && this.rng() < .43 ? extra : this.preferred;
      cells[lane] = pool[Math.floor(this.rng() * pool.length)];
    }
    if (last && cells.every((hazard, lane) => hazard === last.cells[lane]) && cells[safe] === 'open') {
      const other = LANES.find(lane => lane !== safe)!;
      cells[other] = cells[other] === 'wall' ? 'log' : 'wall';
    }
    const kind: PathKind = ['roof', 'vine', 'cache'][Math.floor(index / 5 + 2) % 3] as PathKind;
    const side = safe === 1 ? (this.rng() < .5 ? 0 : 2) : safe;
    const route: Branch | null = zone ? { start: at - 24, end: at + 7, lane: side, kind } : null;
    if (route) cells[side] = 'open';
    const items: Item[] = [];
    for (let i = 0; i < 5; i++) {
      items.push({ at: at - 22 + i * 2.55, lane: safe, y: .72, kind: 'banana', taken: false });
    }
    if (index % 3 === 2) {
      items.push({ at: at + 5, lane: safe, y: .82, kind: BOOSTS[Math.floor(this.rng() * BOOSTS.length)], taken: false });
    }
    if (route) {
      for (let i = 0; i < 4; i++) {
        items.push({ at: at - 14 + i * 2.7, lane: side, y: kind === 'vine' ? 3.05 : 1.04, kind: i === 3 ? 'gold' : 'banana', taken: false });
      }
    }
    const row: Row = { at, cells, safe, items, route, checked: false };
    if (!route) {
      const sides = LANES.filter(lane => lane !== safe);
      const lane = sides[index % sides.length];
      cells[lane] = 'open';
      row.decks = [{ at, lane, kind:'crate' }, { at:at+8.6, lane, kind:'terrace' }];
      if(index>0) row.decks.push({at:at+8.6,lane:sides.find(side=>side!==lane)!,kind:index%2?'crate':'terrace'});
      for (const deck of row.decks) {
        for(const shift of [-1.2, .4, 1.7]) {
          items.push({ at:deck.at+shift, lane:deck.lane, y:DECKS[deck.kind].height+.62, kind:'banana', taken:false });
        }
      }
    }
    if (!reachable(row, last).includes(safe)) {
      throw new Error('Course generated an unreachable witness lane');
    }
    this.previous = row;
    return row;
  }
}
