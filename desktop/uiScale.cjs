'use strict';
// Interface scale for the desktop window. The game is laid out for a 1920x1080 window;
// on a larger one (1440p, 4K, ultrawide) Auto enlarges everything so text and controls
// keep their size on screen instead of shrinking. A scale never leaves the game less
// room than its smallest supported window.

const REFERENCE = { width: 1920, height: 1080 };
const MINIMUM = { width: 1280, height: 720 };
const CHOICES = [1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

// To the nearest 1%: a window a pixel or two short of 4K still gets 200%.
const nearest = value => Math.round(value * 100) / 100;

function fit(size, room) {
  const width = Number(size && size.width);
  const height = Number(size && size.height);
  if (!(width > 0) || !(height > 0)) return 1;
  return Math.min(width / room.width, height / room.height);
}

/** What a saved or requested value means: 'auto', or one of the fixed choices. */
function normalise(setting) {
  const value = Number(setting);
  return CHOICES.includes(value) ? value : 'auto';
}

/** The largest scale that still leaves room for the 1280x720 layout. */
function maxScale(size) {
  return Math.max(1, Math.min(CHOICES[CHOICES.length - 1], nearest(fit(size, MINIMUM))));
}

function autoScale(size) {
  return Math.max(1, Math.min(CHOICES[CHOICES.length - 1], nearest(fit(size, REFERENCE))));
}

function scaleState(setting, size) {
  const chosen = normalise(setting);
  const max = maxScale(size);
  return { setting: chosen, applied: chosen === 'auto' ? autoScale(size) : Math.min(chosen, max), max, choices: CHOICES.filter(choice => choice <= max) };
}

module.exports = { CHOICES, MINIMUM, REFERENCE, autoScale, maxScale, normalise, scaleState };
