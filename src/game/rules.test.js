import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createGame, startChoosing, playRound, continueAfterReveal,
  getTieContenders, checkGameOver,
} from './rules.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8'));
const ATTRS = data.attributes;

function card(id, letter, values, extra = {}) {
  return {
    id, group: Number(id[0]), letter, isTrunfo: false,
    name: `Carro ${id}`, year: 1980, version: '1.0', emoji: '🚗',
    values: { potencia: 100, vmax: 150, zeroa100: 12, consumo: 10, peso: 1000, ...values },
    ...extra,
  };
}

function totalCards(state) {
  return state.players.reduce((sum, p) => sum + p.pile.length, 0) + state.pile.length;
}

function fixedRng(value = 0) {
  return () => value;
}

/** Build a game with explicitly assigned piles so tests are order-independent. */
function setup(piles, options = {}) {
  const names = piles.map((_, i) => `J${i + 1}`);
  const s = createGame(names, piles.flat(), fixedRng(0), options);
  s.players.forEach((p, i) => { p.pile = piles[i].slice(); });
  s.currentPlayerIndex = 0;
  s.phase = 'choose';
  return s;
}

test('card data has 32 unique cards, 8 groups A-D, 1 TRUNFO and all 5 attributes', () => {
  assert.equal(data.cards.length, 32);
  assert.equal(new Set(data.cards.map((c) => c.id)).size, 32);
  assert.equal(data.attributes.length, 5);
  assert.equal(data.attributes.find((a) => a.key === 'peso').direction, 'low');
  assert.equal(data.attributes.find((a) => a.key === 'consumo').direction, 'low');
  assert.equal(data.attributes.find((a) => a.key === 'consumo').unit, 'L/100km');
  assert.equal(data.cards.filter((c) => c.isTrunfo).length, 1);
  assert.equal(data.cards.find((c) => c.isTrunfo).id, '1D');
  for (let g = 1; g <= 8; g++) {
    assert.deepEqual(
      data.cards.filter((c) => c.group === g).map((c) => c.letter).sort(),
      ['A', 'B', 'C', 'D'],
    );
  }
  for (const c of data.cards) {
    assert.equal(c.id, `${c.group}${c.letter}`);
    assert.ok(c.year >= 1970 && c.year <= 1990, `${c.id} year ${c.year}`);
    assert.equal(typeof c.image, 'string', `${c.id} image path`);
    assert.ok(fs.existsSync(new URL(`../../public/${c.image}`, import.meta.url)), `${c.id} image file exists: ${c.image}`);
    assert.ok(c.photoCredit && c.photoUrl, `${c.id} has photo attribution`);
    for (const a of data.attributes) {
      assert.equal(typeof c.values[a.key], 'number', `${c.id}.${a.key}`);
      assert.ok(c.values[a.key] > 0, `${c.id}.${a.key} positive`);
    }
  }
});

test('createGame deals all cards evenly among 4 players', () => {
  const s = createGame(['Ana', 'Beto', 'Cida', 'Duda'], data.cards, fixedRng(0.1));
  assert.equal(s.phase, 'privacy');
  assert.deepEqual(s.players.map((p) => p.pile.length), [8, 8, 8, 8]);
  assert.equal(new Set(s.players.flatMap((p) => p.pile.map((c) => c.id))).size, 32);
  assert.equal(totalCards(s), 32);
});

test('high and low attribute directions pick the right winner', () => {
  const A = card('1A', 'A', { potencia: 80, zeroa100: 15 });
  const B = card('1B', 'B', { potencia: 120, zeroa100: 9 });
  const s = setup([[A], [B]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.lastResult.winnerPlayerId, 'p2');
  assert.equal(totalCards(s), 2);
  assert.deepEqual(s.players[1].pile.map((c) => c.id).sort(), ['1A', '1B']);

  const s2 = setup([[A], [B]]);
  playRound(s2, 'zeroa100', ATTRS);
  assert.equal(s2.lastResult.winnerPlayerId, 'p2');
});

test('TRUNFO beats B/C/D regardless of attribute values', () => {
  const T = card('1A', 'A', { potencia: 1 }, { isTrunfo: true });
  const B = card('1B', 'B', { potencia: 999 });
  const s = setup([[T], [B]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.lastResult.trunfoPlayed, true);
  assert.equal(s.lastResult.trunfoBlocked, false);
  assert.equal(s.lastResult.winnerPlayerId, 'p1');
  assert.equal(totalCards(s), 2);
});

test('TRUNFO is blocked by any A card', () => {
  const T = card('1D', 'D', { potencia: 215 }, { isTrunfo: true });
  const A = card('2A', 'A', { potencia: 50 });
  const B = card('1B', 'B', { potencia: 1 });
  const s = setup([[T], [A], [B]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.lastResult.trunfoPlayed, true);
  assert.equal(s.lastResult.trunfoBlocked, true);
  assert.equal(s.lastResult.winnerPlayerId, 'p2');
  assert.equal(s.lastResult.entries.find((e) => e.playerId === 'p1').reason, 'Bloqueado por carta A');
  assert.equal(totalCards(s), 3);
});

test('tie creates a dispute pile and restricts the tie-break contenders', () => {
  const A = card('1A', 'A', { potencia: 100, vmax: 150 });
  const B = card('1B', 'B', { potencia: 100, vmax: 160 });
  const C = card('1C', 'C', { potencia: 10, vmax: 999 });
  const s = setup([[A], [B], [C]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.lastResult.tie, true);
  assert.deepEqual(s.lastResult.tiePlayerIds, ['p1', 'p2']);
  assert.equal(s.pile.length, 3);
  assert.equal(totalCards(s), 3);
  assert.deepEqual(getTieContenders(s), ['p1', 'p2']);
  assert.equal(s.currentPlayerIndex, 0);

  continueAfterReveal(s);
  assert.equal(s.phase, 'choose');
  playRound(s, 'vmax', ATTRS, getTieContenders(s));
  assert.equal(s.lastResult.tie, false);
  assert.equal(s.lastResult.winnerPlayerId, 'p2');
  assert.equal(s.pile.length, 0);
  assert.equal(s.players[1].pile.length, 3);
  assert.equal(totalCards(s), 3);
});

test('a tied player initiates the tie-break, not the initiator of the tied round', () => {
  const A = card('1A', 'A', { potencia: 10, vmax: 150 });
  const B = card('1B', 'B', { potencia: 100, vmax: 160 });
  const C = card('1C', 'C', { potencia: 100, vmax: 140 });
  const s = setup([[A], [B], [C]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.lastResult.tie, true);
  assert.deepEqual(s.lastResult.tiePlayerIds, ['p2', 'p3']);
  assert.equal(s.currentPlayerIndex, 1);
});

test('tie-break initiator follows table order clockwise from current chooser', () => {
  const A = card('1A', 'A', { potencia: 100, vmax: 150 });
  const B = card('1B', 'B', { potencia: 100, vmax: 140 });
  const C = card('1C', 'C', { potencia: 10, vmax: 120 });
  const s = setup([[A], [B], [C]]);
  s.currentPlayerIndex = 2; // J3 chooses, J1 and J2 tie
  playRound(s, 'potencia', ATTRS);
  assert.deepEqual(s.lastResult.tiePlayerIds, ['p1', 'p2']);
  assert.equal(s.currentPlayerIndex, 0); // wraps around from J3 to J1
});

test('repeated ties never duplicate cards in the dispute pile', () => {
  // All cards tied in potencia; tie-break also ties on consumo; resolved by vmax.
  const A = card('1A', 'A', { potencia: 100, consumo: 10, vmax: 150 });
  const B = card('1B', 'B', { potencia: 100, consumo: 10, vmax: 160 });
  const s = setup([[A], [B]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.pile.length, 2);
  continueAfterReveal(s);
  playRound(s, 'consumo', ATTRS, getTieContenders(s));
  assert.equal(s.pile.length, 2, 'reused cards must not be added twice');
  assert.equal(totalCards(s), 2);
  continueAfterReveal(s);
  playRound(s, 'vmax', ATTRS, getTieContenders(s));
  assert.equal(s.lastResult.winnerPlayerId, 'p2');
  assert.equal(s.pile.length, 0);
  assert.equal(s.players[1].pile.length, 2);
  assert.equal(totalCards(s), 2);
});

test('tied player without cards reuses the last card played', () => {
  const A = card('1A', 'A', { potencia: 100, vmax: 150, zeroa100: 20 });
  const B = card('1B', 'B', { potencia: 100, vmax: 150, zeroa100: 10 });
  const s = setup([[A], [B]]);
  playRound(s, 'potencia', ATTRS); // tie, both piles empty, cards in dispute
  assert.equal(s.players[0].pile.length, 0);
  continueAfterReveal(s);
  playRound(s, 'vmax', ATTRS, getTieContenders(s)); // tie again, reuse both
  assert.equal(s.lastResult.tie, true);
  assert.equal(s.lastResult.entries.every((e) => e.reused), true);
  assert.equal(s.pile.length, 2);
  continueAfterReveal(s);
  playRound(s, 'zeroa100', ATTRS, getTieContenders(s)); // Beto wins with 10s
  assert.equal(s.lastResult.winnerPlayerId, 'p2');
  assert.equal(s.players[1].pile.length, 2);
  assert.equal(totalCards(s), 2);
});

test('Nitro inverts direction once per player and only in nitro mode', () => {
  const A = card('1A', 'A', { potencia: 80 });
  const B = card('1B', 'B', { potencia: 120 });
  const s = setup([[A], [B]], { nitro: true });
  playRound(s, 'potencia', ATTRS, null, true);
  assert.equal(s.lastResult.inverted, true);
  assert.equal(s.lastResult.winnerPlayerId, 'p1'); // lower potencia wins
  assert.equal(s.players[0].nitroAvailable, false);
  assert.equal(s.players[1].nitroAvailable, true);

  const s2 = setup([[A], [B]], { nitro: false });
  assert.throws(() => playRound(s2, 'potencia', ATTRS, null, true), /Nitro indisponível/);
});

test('game over transfers remaining dispute pile to the last player with cards', () => {
  const A = card('1A', 'A', { potencia: 100 });
  const B = card('1B', 'B', { potencia: 10 });
  const s = setup([[A], [B]]);
  playRound(s, 'potencia', ATTRS);
  assert.equal(s.phase, 'gameover');
  assert.equal(s.winnerId, 'p1');
  assert.equal(s.players[0].pile.length, 2);
  assert.equal(totalCards(s), 2);
  checkGameOver(s); // idempotent
  assert.equal(s.players[0].pile.length, 2);
});

test('startChoosing skips players with empty piles', () => {
  const s = setup([[], [], data.cards.slice(0, 2), []]);
  s.phase = 'privacy';
  startChoosing(s);
  assert.equal(s.phase, 'choose');
  assert.equal(s.currentPlayerIndex, 2);
});
