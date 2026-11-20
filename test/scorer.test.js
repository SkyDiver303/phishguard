// Unit tests for the PhishGuard scorer. No browser and no network.
// Run from the project folder: npm test
//
// Add a row to test/samples.js when you add a clue or a brand.

const test = require('node:test');
const assert = require('node:assert/strict');
const scorer = require('../extension/scorer.js');
const samples = require('./samples.js');

const scoreUrl = scorer.scoreUrl;

function ids(result) {
  return result.reasons.map(function (item) { return item.id; });
}

test('labeled samples match the expected risk and clues', function () {
  for (const sample of samples) {
    const result = scoreUrl(sample.url);
    const detail = sample.label + ' -> ' + JSON.stringify({
      score: result.score,
      level: result.level,
      reasons: ids(result),
      hostname: result.hostname,
    });
    assert.equal(result.risky, sample.risky, detail);
    if (sample.reasons) assert.deepEqual(ids(result), sample.reasons, detail);
    if (sample.level) assert.equal(result.level, sample.level, detail);
    for (const reason of result.reasons) {
      assert.equal(typeof reason.title, 'string');
      assert.ok(reason.title.length > 0, sample.label);
      assert.equal(typeof reason.detail, 'string');
      assert.ok(reason.detail.length > 0, sample.label);
    }
  }
});

test('weights and thresholds stay at the documented starter values', function () {
  assert.equal(scorer.RISKY_SCORE, 30);
  assert.equal(scorer.HIGH_SCORE, 45);
  assert.equal(scorer.LONG_URL_LENGTH, 100);
  assert.equal(scorer.SCORE.blocklist, 60);
  assert.equal(scorer.SCORE.ipHost, 50);
  assert.equal(scorer.SCORE.atSign, 50);
  assert.equal(scorer.SCORE.brandImpersonation, 50);
  assert.equal(scorer.SCORE.punycode, 45);
  assert.equal(scorer.SCORE.manySubdomains, 35);
  assert.equal(scorer.SCORE.shortener, 30);
  assert.equal(scorer.SCORE.someSubdomains, 20);
  assert.equal(scorer.SCORE.longUrl, 15);
  assert.equal(scorer.SCORE.noHttps, 10);
});

test('a raw IP score is the sum of the clues that fired', function () {
  const result = scoreUrl('http://192.0.2.55/login');
  assert.equal(result.score, scorer.SCORE.ipHost + scorer.SCORE.noHttps);
  assert.equal(result.hostname, '192.0.2.55');
});

test('invalid and non-web URLs are not flagged and do not throw', function () {
  for (const input of [null, undefined, '', 'not a url', 'javascript:alert(1)', 'chrome://extensions']) {
    const result = scoreUrl(input);
    assert.equal(result.risky, false, String(input));
    assert.deepEqual(result.reasons, []);
  }
});

test('a very long link is only a small clue', function () {
  const long = 'https://en.wikipedia.org/wiki/' + 'a'.repeat(120);
  const result = scoreUrl(long);
  assert.equal(result.risky, false);
  assert.deepEqual(ids(result), ['long-url']);
});

test('a long sign-in URL on a real Microsoft host is not a brand fake', function () {
  const url = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?' + 'a'.repeat(80);
  const result = scoreUrl(url);
  assert.equal(result.risky, false, JSON.stringify(ids(result)));
  assert.equal(ids(result).includes('brand-impersonation'), false);
  assert.equal(ids(result).includes('long-url'), true);
});

test('mixed-case real hosts are trusted', function () {
  const result = scoreUrl('https://WWW.PayPal.COM/SignIn');
  assert.equal(result.risky, false);
  assert.equal(result.hostname, 'www.paypal.com');
});

test('the browser rewrites an all-digits address into an IP', function () {
  const result = scoreUrl('http://2130706433/');
  assert.equal(result.hostname, '127.0.0.1');
  assert.equal(result.risky, true);
  assert.equal(ids(result).includes('ip-host'), true);
});

test('an invalid dotted number is not treated as an IP', function () {
  const result = scoreUrl('https://999.999.999.999/');
  assert.equal(ids(result).includes('ip-host'), false);
});

test('adding a hostname to BLOCKLIST flags it, including subdomains', function () {
  const host = 'student-added-block.example';
  assert.equal(scoreUrl('https://' + host + '/').risky, false);
  scorer.BLOCKLIST.push(host);
  try {
    const result = scoreUrl('https://login.' + host + '/a');
    assert.equal(result.risky, true);
    assert.deepEqual(ids(result), ['blocklist']);
  } finally {
    scorer.BLOCKLIST.pop();
  }
  assert.equal(scoreUrl('https://' + host + '/').risky, false);
});

test('the practice blocklist host used by the test page is present', function () {
  assert.equal(scorer.BLOCKLIST.includes('totally-phishing.example'), true);
});

test('username and password in the site part are the @ clue', function () {
  const result = scoreUrl('https://paypal.com:secret@login.evil.example/secure');
  assert.equal(result.risky, true);
  assert.equal(result.hostname, 'login.evil.example');
  assert.deepEqual(ids(result), ['at-sign']);
});

test('YouTube short links are a caution, not a fake-brand hit', function () {
  const result = scoreUrl('https://youtu.be/example');
  assert.equal(result.risky, true);
  assert.equal(result.level, 'caution');
  assert.deepEqual(ids(result), ['shortener']);
});

test('glued bait words and a trailing lookalike still count', function () {
  const glued = scoreUrl('https://securepaypal.example/login');
  const mine = scoreUrl('https://mypaypal.example/');
  assert.equal(glued.risky, true, JSON.stringify(ids(glued)));
  assert.equal(mine.risky, true, JSON.stringify(ids(mine)));
  assert.equal(ids(glued).includes('brand-impersonation'), true);
  assert.equal(ids(mine).includes('brand-impersonation'), true);
});

test('country Amazon and a Google brand TLD stay trusted', function () {
  assert.equal(scoreUrl('https://www.amazon.com.au/').risky, false);
  assert.equal(scoreUrl('https://blog.google/').risky, false);
  assert.equal(scoreUrl('https://www.google.com/maps').risky, false);
});
