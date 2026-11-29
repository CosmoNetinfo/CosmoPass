'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { services, findService } = require('../lib/services');
test('almeno 40 servizi distinti con icone SVG locali e domini riconosciuti', () => {
  assert.ok(services.length >= 40); assert.equal(new Set(services.map(s => s.id)).size, services.length);
  for (const service of services) {
    assert.match(service.icon, /^assets\/services\/[a-z0-9]+\.svg$/);
    const svg = fs.readFileSync(path.join(__dirname, '..', service.icon), 'utf8'); assert.match(svg, /<svg\b/); assert.doesNotMatch(svg, /<script|<image|href\s*=/i);
    for (const domain of service.domains) { assert.equal(findService(`https://${domain}/login`).id, service.id); assert.equal(findService(`https://accesso.${domain}/login`).id, service.id); }
  }
});
test('riconoscimento per hostname, sottodomini e precedenza del dominio più specifico', () => {
  assert.equal(findService('google.com').id, 'google'); assert.equal(findService('HTTPS://ACCOUNTS.GOOGLE.COM:443/login').id, 'google');
  assert.equal(findService('https://google.com./').id, 'google'); assert.equal(findService('https://mail.google.com').id, 'gmail'); assert.equal(findService('https://drive.google.com').id, 'googledrive');
  assert.equal(findService('https://example.com'), null);
});
test('domini ingannevoli, userinfo, percorsi e omografi non assumono icone di servizi noti', () => {
  for (const url of ['https://google.com.evil.example','https://notgoogle.com','https://evilgoogle.com','https://google-com.example','https://evil.example/google.com','https://evil.example?next=https://google.com','https://google.com@evil.example','https://gοοgle.com','https://googlé.com','https://google.com\\@evil.example','https://goog\tle.com','javascript:google.com','android://google.com','file://google.com','data:text/html,google.com','',null,{},'::::']) assert.equal(findService(url), null, String(url));
  for (const service of services) for (const domain of service.domains) { assert.equal(findService(`https://${domain}.evil.example`), null); assert.notEqual(findService(`https://evil-${domain}`)?.id, service.id); }
});
