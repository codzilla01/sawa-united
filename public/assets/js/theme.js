// Applies the saved (or system) theme before first paint; loaded synchronously in <head>.
(function () {
  var t = null;
  try { t = localStorage.getItem('theme'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  window.setTheme = function (v) {
    document.documentElement.setAttribute('data-theme', v);
    try { localStorage.setItem('theme', v); } catch (e) {}
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', v === 'light' ? '#f6f2e9' : '#0b0b0c');
  };
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'light' ? '#f6f2e9' : '#0b0b0c');
})();
