// Hash of the PIN for the lock screen. Written in plain JavaScript, because the Android app has
// no crypto library. A 4-digit PIN can be guessed by trying all of them, so this only hides it
// from a curious look. The server keeps its own, much stronger hash.

const ROUNDS = 1000;

/** The first 64 constants of SHA-256: fractional parts of the cube roots of prime numbers. */
function makeConstants() {
  const constants = [];
  for (let number = 2; constants.length < 64; number += 1) {
    let isPrime = true;
    for (let divisor = 2; divisor * divisor <= number; divisor += 1) {
      if (number % divisor === 0) isPrime = false;
    }
    if (isPrime) constants.push(((Math.cbrt(number) % 1) * 2 ** 32) | 0);
  }
  return constants;
}

const CONSTANTS = makeConstants();
const START = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
  0x5be0cd19];

/** Turns the bits of a 32-bit number to the right. */
const turn = (word, count) => (word >>> count) | (word << (32 - count));

/** Mixes one block of 16 words into the state. */
function mixBlock(state, block) {
  const words = [...block];
  for (let index = 16; index < 64; index += 1) {
    const early = words[index - 15];
    const late = words[index - 2];
    const first = turn(early, 7) ^ turn(early, 18) ^ (early >>> 3);
    const second = turn(late, 17) ^ turn(late, 19) ^ (late >>> 10);
    words[index] = (words[index - 16] + first + words[index - 7] + second) | 0;
  }
  let [a, b, c, d, e, f, g, h] = state;
  for (let index = 0; index < 64; index += 1) {
    const choice = (e & f) ^ (~e & g);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const first = (h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + choice + CONSTANTS[index]
      + words[index]) | 0;
    const second = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + majority) | 0;
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + first) | 0, c, b, a, (first + second) | 0];
  }
  return [a, b, c, d, e, f, g, h].map((value, index) => (value + state[index]) | 0);
}

/** SHA-256 of a short text with plain letters and digits, as a hex text. */
export function sha256(text) {
  const words = new Array(Math.ceil((text.length + 9) / 64) * 16).fill(0);
  for (let index = 0; index < text.length; index += 1) {
    words[index >> 2] |= text.charCodeAt(index) << (24 - (index % 4) * 8);
  }
  words[text.length >> 2] |= 0x80 << (24 - (text.length % 4) * 8);
  words[words.length - 1] = text.length * 8;
  let state = START;
  for (let start = 0; start < words.length; start += 16) {
    state = mixBlock(state, words.slice(start, start + 16));
  }
  return state.map((word) => (word >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Hash of a PIN with its salt, repeated many times. */
export function hashPin(pin, salt) {
  let hash = `${salt}:${pin}`;
  for (let round = 0; round < ROUNDS; round += 1) hash = sha256(hash + salt);
  return hash;
}
