// Optional sign-in: what is kept from Google's answer, and where the button shows. Run with: node tests/account_test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const js = (f) => fs.readFileSync(path.join(__dirname, '../frontend', f), 'utf8');
function open(origin, saved) {
  const win = {}, store = new Map(saved ? [['snapstudy-account', saved]] : []);
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const document = { getElementById: () => null };
  new Function('window', 'localStorage', 'document', 'location', `${js('config.js')}\n${js('js/account.js')}`)(win, localStorage, document, { origin });
  return win;
}
const site = open('https://snapstudy-self.vercel.app'), id = site.SNAPSTUDY.googleClientId;
const token = (o) => `x.${Buffer.from(JSON.stringify(o)).toString('base64url')}.x`;

assert.match(id, /^\d+-\w+\.apps\.googleusercontent\.com$/);
assert.ok(!/GOCSPX|client_?secret['"]?\s*[:=]/i.test(js('config.js')));   // a secret must never be in the website
assert.ok(site.Account.on && site.Account.id === '');                         // sign-in is offered, never needed
assert.ok(!open('https://example.trycloudflare.com').Account.on);             // hidden where Google would refuse it

// only the ID and the name are kept, not the e-mail address or the picture
assert.deepEqual(site.Account.read(token({ aud: id, sub: '42', name: 'Asha ಆಶಾ', email: 'a@b.c', picture: 'p' })), { id: '42', name: 'Asha ಆಶಾ' });
assert.throws(() => site.Account.read(token({ aud: 'another site', sub: '42', name: 'X' })));

const back = open('https://snapstudy-self.vercel.app', '{"id":"42","name":"Asha"}');
assert.equal(back.Account.id, '42');
assert.equal(open('https://snapstudy-self.vercel.app', 'broken').Account.id, '');
