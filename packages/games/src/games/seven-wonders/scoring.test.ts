import { describe, expect, it } from 'vitest';
import { computeScores, computeWinners, countColor, shieldsOf } from './scoring.js';
import type { ScoreBreakdown, Seat } from './types.js';
import { fixture, type FixtureOpts } from './testkit.js';

const seats: Seat[] = ['p0', 'p1', 'p2'].map((id, i) => ({ id, name: id, seat: i }));

describe('treasury', () => {
  it('scores floor(coins / 3)', () => {
    const s = fixture({ coins: [2, 3, 8] });
    const scores = computeScores(s);
    expect(scores.map((x) => x.treasury)).toEqual([0, 1, 2]);
  });
});

describe('per-category breakdown', () => {
  it('sums military, treasury, wonders and civilian correctly', () => {
    const s = fixture({
      coins: [8, 3, 3],
      cities: [['Altar', 'Pawnshop'], [], []], // 2 + 3 civilian
      wonders: [
        { boardId: 'gizah', stagesBuilt: 2 }, // 3 + 5 wonder VP
        { boardId: 'olympia', stagesBuilt: 0 },
        { boardId: 'rhodos', stagesBuilt: 0 },
      ],
      militaryWins: [3, 0, 0],
      militaryLosses: [1, 0, 0],
    });
    const [p0] = computeScores(s);
    expect(p0).toMatchObject({
      military: 2,
      treasury: 2,
      wonders: 8,
      civilian: 5,
      scientific: 0,
      commercial: 0,
      guilds: 0,
      total: 17,
    });
  });
});

describe('science in scoring', () => {
  it('counts Babylon and Scientists wildcards via brute force', () => {
    const s = fixture({
      cities: [['Apothecary', 'Workshop', 'Scriptorium', "Scientists' Guild"], [], []],
      wonders: [
        { boardId: 'babylon', stagesBuilt: 2 }, // stage 2 = science wildcard
        { boardId: 'olympia', stagesBuilt: 0 },
        { boardId: 'rhodos', stagesBuilt: 0 },
      ],
    });
    const [p0] = computeScores(s);
    // base 1/1/1 + 2 wildcards → (3,1,1) = 9+1+1+7 = 18; guild contributes 0 direct VP.
    expect(p0!.scientific).toBe(18);
    expect(p0!.guilds).toBe(0);
    expect(p0!.wonders).toBe(3); // Babylon stage 1 = 3 VP
  });
});

describe('guild formulas', () => {
  const guildOn = (name: string, opts: FixtureOpts): ScoreBreakdown =>
    computeScores(fixture({ ...opts, cities: [opts.cities![0]!, opts.cities![1]!, [name]] }))[2]!;

  it("Workers' Guild: 1 VP per neighbour brown card", () => {
    const g = guildOn("Workers' Guild", { cities: [['Ore Vein', 'Stone Pit'], ['Lumber Yard'], []] });
    expect(g.guilds).toBe(3);
  });

  it("Craftsmen's Guild: 2 VP per neighbour gray card", () => {
    const g = guildOn("Craftsmen's Guild", { cities: [['Loom'], ['Glassworks'], []] });
    expect(g.guilds).toBe(4);
  });

  it("Strategists' Guild: 1 VP per neighbour defeat token", () => {
    const g = computeScores(
      fixture({ cities: [[], [], ["Strategists' Guild"]], militaryLosses: [2, 1, 0] }),
    )[2]!;
    expect(g.guilds).toBe(3);
  });

  it("Builders' Guild: 1 VP per wonder stage across self + neighbours", () => {
    const g = computeScores(
      fixture({
        cities: [[], [], ["Builders' Guild"]],
        wonders: [
          { boardId: 'gizah', stagesBuilt: 2 },
          { boardId: 'olympia', stagesBuilt: 1 },
          { boardId: 'rhodos', stagesBuilt: 3 },
        ],
      }),
    )[2]!;
    expect(g.guilds).toBe(6);
  });

  it("Shipowners' Guild: 1 VP per own brown + gray + purple (incl. itself)", () => {
    const g = computeScores(
      fixture({ cities: [['Ore Vein', 'Stone Pit', 'Loom', "Shipowners' Guild"], [], []] }),
    )[0]!;
    expect(g.guilds).toBe(4);
  });
});

describe('commercial end VP', () => {
  it('Chamber of Commerce: 2 VP per own gray card', () => {
    const [p0] = computeScores(fixture({ cities: [['Loom', 'Glassworks', 'Chamber of Commerce'], [], []] }));
    expect(p0!.commercial).toBe(4);
  });

  it('Lighthouse: 1 VP per own yellow card (counts itself)', () => {
    const [p0] = computeScores(fixture({ cities: [['Marketplace', 'Tavern', 'Lighthouse'], [], []] }));
    expect(p0!.commercial).toBe(3);
  });
});

describe('shields', () => {
  it('includes red-card shields plus the Rhodos stage', () => {
    const s = fixture({
      cities: [['Stockade', 'Barracks'], [], []],
      wonders: [
        { boardId: 'rhodos', stagesBuilt: 2 },
        { boardId: 'gizah', stagesBuilt: 0 },
        { boardId: 'gizah', stagesBuilt: 0 },
      ],
    });
    expect(shieldsOf(s, 0)).toBe(4); // 1 + 1 red + 2 Rhodos
    expect(countColor(s.cities[0]!, 'red')).toBe(2);
  });
});

describe('winner tie-break', () => {
  const sb = (player: string, total: number, coins: number): ScoreBreakdown => ({
    player,
    military: 0,
    treasury: 0,
    wonders: 0,
    civilian: 0,
    scientific: 0,
    commercial: 0,
    guilds: 0,
    total,
    coins,
  });

  it('breaks a total tie by coins', () => {
    const { winners } = computeWinners([sb('p0', 40, 5), sb('p1', 40, 8), sb('p2', 30, 0)], seats);
    expect(winners).toEqual(['p1']);
  });

  it('shares the win when total and coins both tie', () => {
    const { winners, summary } = computeWinners([sb('p0', 40, 8), sb('p1', 40, 8), sb('p2', 30, 0)], seats);
    expect(winners).toEqual(['p0', 'p1']);
    expect(summary).toContain('share the greatest civilization — 40 points');
  });
});
