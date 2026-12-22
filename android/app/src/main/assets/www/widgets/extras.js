// This fork's whole panel side, imported by main.js with its one hook line, so the panel's index.html stays exactly as
// upstream has it (its script and style tags are where upstream works most, and where merges conflicted): the Sonar
// Mixer, Game performance, Display modes, Speed test, Twitch, the Habit tracker and the Hydration reminder.
// The text: the i18n files are plain scripts (the settings page loads them as such through fork-settings.js), imported
// here first. They run after the deferred i18n.js, which comes before main.js in the page, and before any widget
// renders. The styles: sonar.css and extras.css, added below.
import '../demo-extras.js'; // the web demo's answers for these widgets (does nothing outside the demo)
import '../sonar-i18n.js';
import '../extras-i18n.js';
import '../hydration-i18n.js';
import { WIDGET_ICONS } from '../main.js';
import './sonar.js';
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

// The styles go where index.html used to link them, right before appearance.css, so the themes still come after them in
// the cascade. The page renders its widgets only once the computer's config arrives, by when these local files are in.
for (const href of ['sonar.css', 'extras.css']) {
  if (document.querySelector(`link[href="${href}"]`)) continue;
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
  const before = document.querySelector('link[href="appearance.css"]');
  if (before) before.before(link); else document.head.append(link);
}
