// Kartu kustom dari tema JSON pemain: validasi (trust boundary) & benar-benar dipakai engine.
import { describe, expect, it } from 'vitest';
import { THEMES, applyAction, buildCustomDecks, createGame, customDecksErrors, migrateState, validateTheme, type NewPlayer } from '../src';

const P = (n: number): NewPlayer[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: '#fff', token: i }));

describe('kartu kustom', () => {
  it('efek tidak valid ditolak dengan pesan jelas', () => {
    expect(customDecksErrors({ chance: [{ text: 'x', effect: { kind: 'money', amount: 999999 } }] })[0]).toMatch(/money.amount/);
    expect(customDecksErrors({ chance: [{ text: 'x', effect: { kind: 'teleport' } }] })[0]).toMatch(/kind tidak dikenal/);
    expect(customDecksErrors({ community: [] })[0]).toMatch(/1\.\.30/);
    expect(customDecksErrors({ chance: [{ text: '', effect: { kind: 'jail' } }] })[0]).toMatch(/text wajib/);
    expect(customDecksErrors({ chance: [{ text: 'ok', effect: { kind: 'advance', to: 5 } }] })).toEqual([]);
  });

  it('tema dengan decks & tileFx lolos validasi; tileFx salah ditolak', () => {
    const base = THEMES[0];
    expect(validateTheme({ ...base, id: 'x', decks: { chance: [{ text: 'Hadiah', effect: { kind: 'money', amount: 10 } }] }, tileFx: { '5': { anim: 'train', caption: 'Tut tut' } } })).toEqual([]);
    expect(validateTheme({ ...base, id: 'x', tileFx: { '77': { emoji: '🎉' } } }).join()).toMatch(/0\.\.39/);
    expect(validateTheme({ ...base, id: 'x', tileFx: { '3': { caption: 'tanpa emoji/anim' } } }).join()).toMatch(/butuh anim, emoji, atau custom/);
  });

  it('kartu kustom dipakai saat mendarat di Kesempatan', () => {
    const decks = { chance: [{ text: 'Bonus {m:77}', effect: { kind: 'money' as const, amount: 77 } }] };
    let hit = 0;
    for (let seed = 1; seed < 400 && hit < 3; seed++) {
      let s = createGame(P(2), seed, {}, decks);
      expect(s.cardDefs?.chance?.[0]).toMatchObject({ id: 'xc1', text: 'Bonus {m:77}' });
      expect(s.cardDefs?.community).toBeUndefined(); // tumpukan lain tetap bawaan
      s = applyAction(s, 'p0', { type: 'roll' });
      if (s.players[0].pos !== 7 || s.dice[0] === s.dice[1]) continue;
      hit++;
      expect(s.players[0].cash).toBe(1500 + 77);
      expect(s.events.some((e) => e.type === 'card' && e.card === 'xc1')).toBe(true);
    }
    expect(hit).toBeGreaterThan(0);
  });

  it('kartu bebas penjara kustom dipegang lalu kembali ke tumpukan; save dimuat ulang tetap utuh', () => {
    const decks = buildCustomDecks({ chance: [{ text: 'Bebas!', effect: { kind: 'jailFree' } }, { text: 'Denda', effect: { kind: 'money', amount: -5 } }] });
    expect(decks.chance?.map((c) => c.id)).toEqual(['xc1', 'xc2']);
    const s = createGame(P(2), 3, {}, { chance: [{ text: 'Bebas!', effect: { kind: 'jailFree' } }] });
    const again = migrateState(JSON.parse(JSON.stringify(s)));
    expect(again.decks.chance).toEqual(['xc1']);
    expect(again.cardDefs?.chance?.[0].effect.kind).toBe('jailFree');
  });

  it('kartu "maju ke petak Kesempatan" tidak bikin rekursi tanpa akhir', () => {
    const decks = { chance: [{ text: 'Maju ke Kesempatan', effect: { kind: 'advance' as const, to: 7 } }] };
    let hit = 0;
    for (let seed = 1; seed < 400 && hit < 3; seed++) {
      let s = createGame(P(2), seed, {}, decks);
      s = applyAction(s, 'p0', { type: 'roll' });
      if (s.players[0].pos !== 7) continue;
      hit++;
      expect(s.events.filter((e) => e.type === 'card').length).toBeLessThanOrEqual(3);
    }
    expect(hit).toBeGreaterThan(0);
  });
});

describe('aturan rumah', () => {
  it('Permainan Singkat dengan uang awal kecil: saldo tidak minus', () => {
    for (let seed = 1; seed < 30; seed++)
      for (const p of createGame(P(6), seed, { shortGame: true, startCash: 500 }).players) expect(p.cash).toBeGreaterThanOrEqual(0);
  });
});

describe('kartu rahasia', () => {
  it('isi kartu hanya dikirim ke pengambilnya; lokal: kartu bot tertutup', async () => {
    const { stateFor, cardVisible } = await import('../src');
    let s = createGame(P(3), 1);
    s = { ...s, events: [...s.events, { seq: 99, type: 'card', player: 'p1', deck: 'chance', card: 'c6' }], lastCard: { deck: 'chance', id: 'c6' } };
    const own = stateFor(s, 'p1').events.find((e) => e.type === 'card');
    const other = stateFor(s, 'p0').events.find((e) => e.type === 'card');
    const watcher = stateFor(s, null).events.find((e) => e.type === 'card');
    expect(own).toMatchObject({ card: 'c6' });
    expect(other).toMatchObject({ card: '', player: 'p1', deck: 'chance' });
    expect(watcher).toMatchObject({ card: '' });
    expect(stateFor(s, 'p0').lastCard).toBeNull();
    expect(stateFor(s, 'p0').rng).toBe(0);
    // lokal (me = null): manusia terlihat, bot tertutup
    s.players[2].bot = true;
    expect(cardVisible(s, { player: 'p1', card: 'c6' }, null)).toBe(true);
    expect(cardVisible(s, { player: 'p2', card: 'c6' }, null)).toBe(false);
    expect(cardVisible(s, { player: 'p1', card: 'c6' }, 'p0')).toBe(false);
  });
});

describe('animasi petak buatan sendiri', () => {
  it('custom valid lolos, nilai di luar batas ditolak', () => {
    const base = THEMES[0];
    const ok = { motion: 'confetti', emojis: '🎉🎊', count: 20, size: 1, speed: 1, glow: '#fbbf24', sound: 'win' };
    expect(validateTheme({ ...base, id: 'x', tileFx: { '5': { custom: ok, caption: 'Pesta' } } })).toEqual([]);
    expect(validateTheme({ ...base, id: 'x', tileFx: { '5': { custom: { ...ok, motion: 'teleport' } } } }).join()).toMatch(/custom.motion/);
    expect(validateTheme({ ...base, id: 'x', tileFx: { '5': { custom: { ...ok, count: 99 } } } }).join()).toMatch(/custom.count/);
    expect(validateTheme({ ...base, id: 'x', tileFx: { '5': { custom: { ...ok, sound: 'boom' } } } }).join()).toMatch(/custom.sound/);
  });
});
