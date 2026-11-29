import { BOOSTS, Course, DECKS, laneHeight, laneX } from './course.ts';
import type { Boost, Branch, Deck, Hazard, Lane, Row } from './course.ts';
import { POWERS } from './content.ts';
import type { Mode } from './content.ts';

export type Move = 'left' | 'right' | 'jump' | 'slide';
export type RunEvent = 'banana' | 'gold' | 'boost' | 'jump' | 'land' | 'slide' | 'trick' | 'hit' | 'chase' | 'record' | 'vine' | 'win';
export type EndReason = 'crash' | 'time' | 'win';
export type Objective = { distance: number; gold: number };
const PACE = {
  classic:[14,29], relax:[12,22], hardcore:[19,33], time:[14,29], adventure:[14,29], daily:[16,29],
} as const;

export class Run {
  readonly course: Course;
  readonly mode: Mode;
  readonly upgrades: Partial<Record<Boost, number>>;
  readonly objective?: Objective;
  rows: Row[] = [];
  routes: Branch[] = [];
  effects: Partial<Record<Boost, number>> = {};
  events: RunEvent[] = [];
  distance = 0;
  elapsed = 0;
  speed = 14;
  lane: Lane = 1;
  x = 0;
  altitude = 0;
  velocity = 0;
  slide = 0;
  invulnerable = 0;
  chase = 0;
  stumble = 0;
  swing = 0;
  score = 0;
  bananas = 0;
  gold = 0;
  tricks = 0;
  hits = 0;
  combo = 0;
  bestCombo = 0;
  over = false;
  reason?: EndReason;
  crashHazard?: Hazard;
  continued = false;
  activeBoost?: Boost;
  private jumpBuffer = 0;
  private slideOnLand = false;
  private pendingLane = 0;
  private shiftCooldown = 0;
  private usedVine = -1;
  private standing?: Deck;
  private deckContact?: Deck;

  constructor(mode: Mode, seed: number, upgrades: Partial<Record<Boost, number>>, hazards?: readonly Hazard[], objective?: Objective) {
    this.mode = mode;
    this.speed = PACE[mode][0];
    this.upgrades = upgrades;
    this.objective = objective;
    this.course = new Course(seed, mode === 'hardcore' || mode === 'daily', hazards);
    this.fill();
  }

  get ground() { return laneHeight(this.distance, this.x, this.routes); }
  get height() { return this.ground + this.altitude; }
  get onDeck() { return !!this.standing; }
  get airborne() { return this.altitude > 0 && !this.standing; }
  get shadowHeight() { return this.standing ? this.height : this.ground; }
  get multiplier() { return (1 + Math.min(4, Math.floor(this.combo / 3)) * .5) * (this.effects.double ? 2 : 1); }

  input(move: Move) {
    if (this.over) return;
    if (move === 'left' || move === 'right') {
      const direction = move === 'left' ? -1 : 1;
      if (this.shiftCooldown <= 0) this.shift(direction);
      else this.pendingLane = direction;
    } else if (this.effects.wings) {
      return;
    } else if (move === 'jump') {
      this.jumpBuffer = .16;
    } else if (this.airborne && this.altitude > .05) {
      this.velocity = Math.min(this.velocity, -16);
      this.swing = 0;
      this.slideOnLand = true;
    } else {
      this.startSlide();
    }
  }

  private shift(direction: number) {
    this.lane = Math.max(0, Math.min(2, this.lane + direction)) as Lane;
    this.shiftCooldown = .11;
  }

  private startSlide() {
    this.slide = .76;
    this.events.push('slide');
  }

  private launch() {
    this.jumpBuffer = 0;
    this.slide = 0;
    const route = this.routes.find(r => r.kind === 'vine' && this.lane === r.lane
      && this.distance > r.start + 2 && this.distance < r.end - 6 && this.usedVine !== r.start);
    if (route) {
      this.usedVine = route.start;
      this.swing = 1.03;
      this.velocity = 11.5;
      this.trick('vine');
    } else {
      this.velocity = this.effects.spring ? 14 : 10.5;
      this.events.push('jump');
    }
    this.standing = undefined;
    this.altitude = Math.max(this.altitude, .01);
  }

  private fill() {
    while (!this.rows.length || this.rows[this.rows.length - 1].at < this.distance + 155) {
      const row = this.course.next();
      this.rows.push(row);
      if (row.route) this.routes.push(row.route);
    }
  }

  private trick(event: RunEvent = 'trick') {
    this.tricks++;
    this.combo++;
    this.bestCombo = Math.max(this.combo, this.bestCombo);
    this.score += 36 * this.multiplier;
    this.events.push(event);
  }

  private hit(hazard: Hazard, fatal: boolean) {
    if (this.effects.rush || this.effects.wings || this.invulnerable > 0) return;
    if (this.effects.shield) {
      delete this.effects.shield;
      this.invulnerable = 1.25;
      this.events.push('boost');
      return;
    }
    this.hits++;
    this.events.push('hit');
    this.combo = 0;
    if (this.mode !== 'relax' && (fatal || hazard === 'gap' || this.mode === 'hardcore' || this.chase > 0)) {
      this.over = true;
      this.reason = 'crash';
      this.crashHazard = hazard;
      return;
    }
    this.stumble = .55;
    this.invulnerable = .82;
    this.chase = 9;
    this.events.push('chase');
  }

  private contact(row: Row) {
    const lane = Math.max(0, Math.min(2, Math.round(this.x / 2.5 + 1))) as Lane;
    const hazard = row.cells[lane];
    const above = Math.max(this.altitude, this.effects.wings ? 3.65 : 0);
    switch (hazard) {
      case 'open': break;
      case 'wall': case 'pillar':
        if (above < 2.45) this.hit(hazard, true);
        else this.trick();
        break;
      case 'gate': case 'beam':
        if (above < 2.75 && (this.slide <= 0 || above > .14)) this.hit(hazard, false);
        else this.trick();
        break;
      case 'log':
      case 'barrel':
      case 'gap':
        if (above < (hazard === 'gap' ? .5 : .71)) this.hit(hazard, false);
        else this.trick();
        break;
    }
    if (hazard === 'open' && row.route?.lane === lane && row.route.kind === 'roof' && this.ground > .7) this.trick();
  }

  private collect() {
    const magnet = !!this.effects.magnet;
    for (const row of this.rows) {
      if (row.at > this.distance + 29 || row.at < this.distance - 14) continue;
      for (const item of row.items) {
        if (item.taken || Math.abs(item.at - this.distance) > (magnet ? 5 : 1.22)) continue;
        const x = laneX(item.lane);
        const y = item.y + laneHeight(item.at, x, this.routes);
        const boostedPickup = (magnet || this.effects.wings) && (item.kind === 'banana' || item.kind === 'gold');
        if (!boostedPickup && (Math.abs(this.x - x) > .76 || Math.abs(this.height + .66 - y) > 1.12)) continue;
        item.taken = true;
        if (item.kind === 'banana' || item.kind === 'gold') {
          const value = (item.kind === 'gold' ? 12 : 1) * (this.effects.fever ? 3 : 1);
          this.gold += Number(item.kind === 'gold');
          this.bananas += value;
          this.score += value * 15 * this.multiplier;
          this.events.push(item.kind);
        } else {
          this.activeBoost = item.kind;
          this.effects[item.kind] = POWERS[item.kind].time + 2 * (this.upgrades[item.kind] ?? 0);
          this.events.push('boost');
        }
      }
    }
  }

  private resolveDeck(dt:number) {
    if(this.effects.wings){
      this.standing=undefined;
      this.deckContact=undefined;
      this.slide=0;
      this.swing=0;
      this.jumpBuffer=0;
      this.slideOnLand=false;
      this.velocity=0;
      this.altitude+=(3.65-this.altitude)*(1-Math.exp(-9*dt));
      return;
    }
    let deck:Deck|undefined;
    search: for (const row of this.rows) {
      if (!row.decks || this.distance < row.at - 3 || this.distance > row.at + 12) continue;
      for (const part of row.decks) {
        const { length, width } = DECKS[part.kind];
        if (Math.abs(part.at-this.distance)>length/2 || Math.abs(laneX(part.lane)-this.x)>width/2) continue;
        deck=part;
        break search;
      }
    }
    const previous = this.altitude;
    if (this.standing !== deck || this.effects.wings) this.standing = undefined;
    if (this.airborne) {
      this.velocity -= (this.swing > 0 ? 13 : 24) * dt;
      this.altitude += this.velocity * dt;
      const top = deck ? DECKS[deck.kind].height : 0;
      if (!this.effects.wings && deck && previous >= top && this.altitude <= top && this.velocity <= 0) {
        this.standing = deck;
        this.altitude = top;
        this.trick();
      }
      if (this.standing || this.altitude <= 0) {
        this.altitude = Math.max(0, this.altitude);
        this.velocity = 0;
        this.events.push('land');
        if (this.slideOnLand) this.startSlide();
        this.slideOnLand = false;
      }
    }
    if (deck && this.deckContact !== deck && !this.standing && this.altitude < DECKS[deck.kind].height) {
      this.hit('wall', true);
    }
    this.deckContact = deck;
  }

  tick(step: number) {
    if (this.over) return;
    const dt = this.mode === 'time' ? Math.min(step, 120 - this.elapsed) : step;
    this.elapsed += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.chase = Math.max(0, this.chase - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.slide = Math.max(0, this.slide - dt);
    this.swing = Math.max(0, this.swing - dt);
    this.shiftCooldown -= dt;
    if (this.pendingLane && this.shiftCooldown <= 0) {
      this.shift(this.pendingLane);
      this.pendingLane = 0;
    }
    this.x += (laneX(this.lane) - this.x) * (1 - Math.exp(-15 * dt));
    if (this.jumpBuffer > 0 && !this.airborne) this.launch();
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    for (const boost of BOOSTS) {
      const remaining = this.effects[boost];
      if (remaining === undefined) continue;
      if (remaining > dt) this.effects[boost] = remaining - dt;
      else {
        delete this.effects[boost];
        if(boost==='wings') this.invulnerable=Math.max(this.invulnerable,.95);
      }
    }

    const [initial, limit] = PACE[this.mode];
    const pace = initial + (limit - initial) * this.elapsed / (this.elapsed + 52);
    const target = (pace + (this.effects.rush ? 4.8 : 0)) * (this.stumble ? .62 : 1);
    this.speed += (target - this.speed) * (1 - Math.exp(-4.5 * dt));
    this.distance += this.speed * dt;
    this.score += this.speed * dt * 1.5 * this.multiplier;
    this.fill();
    this.resolveDeck(dt);
    for (const row of this.rows) {
      if (!row.checked && this.distance >= row.at) {
        row.checked = true;
        this.contact(row);
      }
    }
    this.collect();
    while (this.rows[0].at < this.distance - 32) this.rows.shift();
    while (this.routes.length && this.routes[0].end < this.distance - 30) this.routes.shift();

    if (!this.over && this.mode === 'time' && this.elapsed >= 120 - 1e-7) {
      this.elapsed = 120;
      this.over = true;
      this.reason = 'time';
    }
    if (!this.over && this.objective && this.distance >= this.objective.distance && this.gold >= this.objective.gold) {
      this.over = true;
      this.reason = 'win';
      this.events.push('win');
    }
  }

  continueRun() {
    if (!this.over || this.reason !== 'crash' || this.continued || this.mode === 'hardcore' || this.mode === 'daily') return false;
    this.continued = true;
    this.over = false;
    this.reason = undefined;
    this.invulnerable = 4;
    this.chase = 0;
    this.stumble = 0;
    return true;
  }
}
