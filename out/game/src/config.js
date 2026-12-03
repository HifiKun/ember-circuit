// Ember Circuit — tuning constants. One place for every number the race
// balances on, so a tweak here is a tweak everywhere.
export const STEP = 1 / 60;
export const SEED_DEFAULT = 7;
export const BEST_KEY = 'ember-circuit-best-ms';

export const TRACK = {
  width: 14,
  halfWidth: 7,
  samples: 600,
  laps: 3,
};

export const PLAYER = {
  accel: 30,
  brake: 46,
  reverseAccel: 14,
  maxSpeed: 58,
  maxReverse: 10,
  drag: 0.35,
  offTrackDrag: 2.4,
  offTrackMax: 22,
  steerMax: 0.55,
  steerSpeed: 2.6,
  grip: 8.5,
};

export const AI = {
  count: 3,
  baseSpeeds: [47, 50, 53],
  rubberBand: 0.07,
  lookAhead: 26,
};

export const RACE = {
  countdownSeconds: 3,
  startGap: 9,
};
