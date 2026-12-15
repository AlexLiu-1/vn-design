// src/util/round.ts
var round1 = (n) => Math.round(n * 10) / 10;
var round2 = (n) => Math.round(n * 100) / 100;
var round3 = (n) => Math.round(n * 1e3) / 1e3;
var round4 = (n) => Math.round(n * 1e4) / 1e4;
var round5 = (n) => Math.round(n * 1e5) / 1e5;

export {
  round1,
  round2,
  round3,
  round4,
  round5
};
