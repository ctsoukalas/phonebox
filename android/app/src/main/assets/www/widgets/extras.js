// This fork's widgets, imported by main.js with one line so upstream merges stay easy: Game performance, Display modes,
// Speed test, Twitch, the Habit tracker and the Hydration reminder. Their styles are in extras.css, their text in
// extras-i18n.js (hydration-i18n.js for the Hydration reminder).
import { WIDGET_ICONS } from '../main.js';
import './game-perf.js';
import './display-modes.js';
import './speedtest.js';
import './twitch.js';
import './habits.js';
import './hydration.js';

// The page buttons' icons (Sonar Mixer's too, so main.js's WIDGET_ICONS line stays as upstream has it). main.js defines WIDGET_ICONS after its imports run, so they are added once it has loaded
// (reading it earlier throws a ReferenceError: then this tries again a moment later).
const addIcons = () => {
  try { Object.assign(WIDGET_ICONS, { 'sonar-mixer': '🎧', 'game-perf': '🎮', 'display-modes': '🖥️', speedtest: '⚡', twitch: '📺', habits: '🔥', hydration: '💧' }); }
  catch (e) { if (e instanceof ReferenceError) setTimeout(addIcons, 0); else throw e; }
};
queueMicrotask(addIcons);
