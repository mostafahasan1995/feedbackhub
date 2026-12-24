// Runs before the first paint, so a reload does not flash the wrong theme or direction.
// Appearance (src/app/appearance/appearance.ts) writes this memory. The server's answer wins later.
(function () {
  try {
    var cached = JSON.parse(localStorage.getItem('feedbackhub.appearance')) || {};
    var html = document.documentElement;
    if (cached.theme === 'light' || cached.theme === 'dark') html.dataset.mode = cached.theme;
    if (cached.language === 'en' || cached.language === 'ar') {
      html.lang = cached.language;
      html.dir = cached.language === 'ar' ? 'rtl' : 'ltr';
    }
  } catch (e) {
    // No storage or a broken entry: the device's theme and English.
  }
})();
