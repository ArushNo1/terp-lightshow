import { MIN_ON_GAP_MS } from '../compiler/check-payload.mjs';
import { seatcode } from '../runtime/seatcode.js';
import { pulse } from './grid.js';

const CODES = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
};
const WORD_GAP = 7;

// Text -> [onUnits, offUnits] pulses; offUnits is the silence after the pulse (0 after the last).
// Dot 1 on, dash 3 on; gaps: 1 within a letter, 3 between letters, 7 between words.
export function morsePulses(text) {
  if (typeof text !== 'string' || text.trim() === '') throw new RangeError('text must be a nonempty string');
  const pulses = [];
  const words = text.trim().split(/ +/);
  words.forEach((word, wordIndex) => {
    [...word].forEach((char, charIndex) => {
      const code = CODES[char.toUpperCase()];
      if (!code) throw new RangeError(`text contains unsupported character ${JSON.stringify(char)}; use A-Z, 0-9 and spaces`);
      [...code].forEach((mark, markIndex) => {
        const last = markIndex === code.length - 1;
        const gap = !last ? 1 : charIndex < word.length - 1 ? 3 : wordIndex < words.length - 1 ? WORD_GAP : 0;
        pulses.push([mark === '.' ? 1 : 3, gap]);
      });
    });
  });
  return pulses;
}

export function morse({ venue, startMs, text, unitMs, loops = 1 }) {
  const minUnitMs = Math.ceil(MIN_ON_GAP_MS / 2);
  if (!Number.isSafeInteger(startMs) || startMs < 0 ||
      !Number.isSafeInteger(unitMs) || unitMs < minUnitMs ||
      !Number.isSafeInteger(loops) || loops < 1) {
    throw new RangeError(`startMs must be nonnegative, unitMs an integer of at least ${minUnitMs}, and loops a positive integer`);
  }
  const pulses = morsePulses(text);

  const events = [];
  let cursor = 0;
  for (let loop = 0; loop < loops; loop += 1) {
    pulses.forEach(([onUnits, offUnits], index) => {
      events.push(...pulse(startMs + cursor * unitMs, startMs + (cursor + onUnits) * unitMs));
      cursor += onUnits + (index === pulses.length - 1 ? WORD_GAP : offUnits);
    });
  }
  if (!Number.isSafeInteger(startMs + cursor * unitMs)) throw new RangeError('morse ends outside the safe integer range');

  const seats = {};
  for (const [code, { rows, cols }] of Object.entries(venue.sections)) {
    if (!Number.isSafeInteger(rows) || rows < 1 || !Number.isSafeInteger(cols) || cols < 1) {
      throw new RangeError(`section ${code} must have positive integer grid dimensions`);
    }
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        seats[seatcode(code, row, col)] = events.map(event => ({ ...event }));
      }
    }
  }
  return seats;
}
