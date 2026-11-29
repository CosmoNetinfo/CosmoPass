'use strict';
(() => {
  const key = 'cosmopass-theme', media = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  try { const saved = localStorage.getItem(key); if (['light', 'dark'].includes(saved)) preference = saved; } catch { /* Tema di sistema se lo storage non è disponibile. */ }
  function apply() {
    const effective = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    document.documentElement.dataset.theme = effective;
    const toggle = document.getElementById('theme-toggle'), reset = document.getElementById('theme-system');
    if (toggle) {
      const label = `Passa al tema ${effective === 'dark' ? 'chiaro' : 'scuro'}`;
      toggle.setAttribute('aria-label', label); toggle.title = `${label}${preference === 'system' ? ' · ora segue il sistema' : ''}`;
      toggle.replaceChildren();
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS(svg.namespaceURI, 'use');
      svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); use.setAttribute('href', `assets/icons.svg#${effective === 'dark' ? 'sun' : 'moon'}`); svg.append(use); toggle.append(svg);
    }
    if (reset) reset.hidden = preference === 'system';
  }
  function setPreference(value) {
    if (!['system', 'light', 'dark'].includes(value)) return;
    preference = value;
    try { if (value === 'system') localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* La scelta resta valida per questa sessione. */ }
    apply();
  }
  apply(); media.addEventListener('change', () => { if (preference === 'system') apply(); });
  document.addEventListener('DOMContentLoaded', () => {
    apply(); document.getElementById('theme-toggle').onclick = () => setPreference(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('theme-system').onclick = () => setPreference('system');
  });
  window.cosmoTheme = Object.freeze({ setPreference, apply });
})();
