// This fork's settings-page side, loaded by settings.html with its one hook line, so the page's script tags stay as
// upstream has them: the text of the fork's widgets (also used by the layout editor's catalogue on this page) and the
// Game performance and Twitch cards; in the web demo, demo-extras.js's made-up answers for them. They load in this order, before the page's own script runs (which renders the
// Sonar option with that text): a parser-inserted script's document.write runs the scripts it writes before the
// parser goes on. Names are resolved next to this file (the panel folder), wherever the page is served from.
(function () {
  var here = document.currentScript && document.currentScript.src;
  ['demo-extras.js', 'sonar-i18n.js', 'extras-i18n.js', 'hydration-i18n.js', 'extras-settings.js'].forEach(function (name) {
    document.write('<script src="' + (here ? new URL(name, here).href : '../panel/' + name) + '"><\/script>');
  });
})();
