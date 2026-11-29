'use strict';
// Un solo modulo condiviso dai test Node e dal renderer sandboxed.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CosmoServices = api;
})(globalThis, function () {
  const definitions = [
    ['google', 'Google', ['google.com', 'google.it']],
    ['gmail', 'Gmail', ['gmail.com', 'mail.google.com']],
    ['googledrive', 'Google Drive', ['drive.google.com']],
    ['googlecalendar', 'Google Calendar', ['calendar.google.com']],
    ['youtube', 'YouTube', ['youtube.com', 'youtu.be']],
    ['facebook', 'Facebook', ['facebook.com', 'fb.com']],
    ['instagram', 'Instagram', ['instagram.com']],
    ['whatsapp', 'WhatsApp', ['whatsapp.com', 'wa.me']],
    ['threads', 'Threads', ['threads.net', 'threads.com']],
    ['telegram', 'Telegram', ['telegram.org', 't.me']],
    ['signal', 'Signal', ['signal.org']],
    ['discord', 'Discord', ['discord.com', 'discordapp.com']],
    ['zoom', 'Zoom', ['zoom.us']],
    ['dropbox', 'Dropbox', ['dropbox.com']],
    ['github', 'GitHub', ['github.com']],
    ['gitlab', 'GitLab', ['gitlab.com']],
    ['bitbucket', 'Bitbucket', ['bitbucket.org']],
    ['stackoverflow', 'Stack Overflow', ['stackoverflow.com']],
    ['reddit', 'Reddit', ['reddit.com']],
    ['pinterest', 'Pinterest', ['pinterest.com', 'pinterest.it']],
    ['tiktok', 'TikTok', ['tiktok.com']],
    ['twitch', 'Twitch', ['twitch.tv']],
    ['spotify', 'Spotify', ['spotify.com']],
    ['apple', 'Apple', ['apple.com']],
    ['icloud', 'iCloud', ['icloud.com']],
    ['netflix', 'Netflix', ['netflix.com']],
    ['paypal', 'PayPal', ['paypal.com']],
    ['ebay', 'eBay', ['ebay.com', 'ebay.it', 'ebay.de', 'ebay.co.uk']],
    ['airbnb', 'Airbnb', ['airbnb.com', 'airbnb.it']],
    ['steam', 'Steam', ['steampowered.com', 'steamcommunity.com']],
    ['epicgames', 'Epic Games', ['epicgames.com']],
    ['notion', 'Notion', ['notion.so', 'notion.com']],
    ['trello', 'Trello', ['trello.com']],
    ['asana', 'Asana', ['asana.com']],
    ['figma', 'Figma', ['figma.com']],
    ['proton', 'Proton', ['proton.me', 'protonmail.com']],
    ['bitwarden', 'Bitwarden', ['bitwarden.com']],
    ['1password', '1Password', ['1password.com', '1password.eu', '1password.ca']],
    ['wordpress', 'WordPress', ['wordpress.com', 'wordpress.org']],
    ['shopify', 'Shopify', ['shopify.com', 'myshopify.com']],
    ['cloudflare', 'Cloudflare', ['cloudflare.com']],
    ['digitalocean', 'DigitalOcean', ['digitalocean.com']],
    ['vercel', 'Vercel', ['vercel.com']],
    ['netlify', 'Netlify', ['netlify.com']],
    ['atlassian', 'Atlassian', ['atlassian.com']],
    ['duolingo', 'Duolingo', ['duolingo.com']],
    ['wikipedia', 'Wikipedia', ['wikipedia.org']],
  ];
  const services = Object.freeze(definitions.map(([id, name, domains]) => Object.freeze({ id, name, domains: Object.freeze(domains), icon: `assets/services/${id}.svg` })));
  // La corrispondenza più specifica precede il dominio generico (mail.google.com).
  const domains = services.flatMap(service => service.domains.map(domain => ({ domain, service }))).sort((a, b) => b.domain.length - a.domain.length);
  function findService(value) {
    if (typeof value !== 'string' || value.length > 4096 || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
    let url;
    try { url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`); } catch { return null; }
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    return domains.find(({ domain }) => hostname === domain || hostname.endsWith(`.${domain}`))?.service || null;
  }
  return Object.freeze({ services, findService });
});
