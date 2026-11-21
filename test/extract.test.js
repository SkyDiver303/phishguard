// Tests for pulling addresses out of highlighted text.

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractUrls } = require('../extension/extract.js');
const { scoreUrl } = require('../extension/scorer.js');

test('a sentence with no address returns nothing', function () {
  assert.deepEqual(extractUrls('Please bring a pencil to class.'), []);
  assert.deepEqual(extractUrls(''), []);
  assert.deepEqual(extractUrls('readme.md and node.js are file names'), []);
});

test('full links and bare domains are both found', function () {
  const text = 'Review paypa1.example and also https://www.paypal.com/signin today.';
  const found = extractUrls(text);
  assert.deepEqual(found.map(function (item) { return item.text; }), [
    'paypa1.example',
    'https://www.paypal.com/signin',
  ]);
  assert.equal(found[0].url, 'https://paypa1.example/');
  assert.equal(found[1].url, 'https://www.paypal.com/signin');
});

test('a bare short link keeps its path', function () {
  const found = extractUrls('The short link bit.ly/phishguard-practice is hidden.');
  assert.equal(found.length, 1);
  assert.equal(found[0].text, 'bit.ly/phishguard-practice');
  assert.equal(found[0].url, 'https://bit.ly/phishguard-practice');
});

test('trailing punctuation is not part of the address', function () {
  const found = extractUrls('Open (https://paypa1.example/signin).');
  assert.equal(found.length, 1);
  assert.equal(found[0].text, 'https://paypa1.example/signin');
});

test('the same address is only returned once', function () {
  const found = extractUrls('paypa1.example and again paypa1.example');
  assert.equal(found.length, 1);
});

test('an email keeps the domain, not the mailbox', function () {
  const found = extractUrls('Write to help@school.edu for a pass.');
  assert.equal(found.length, 1);
  assert.equal(found[0].text, 'school.edu');
  assert.equal(found[0].url, 'https://school.edu/');
});

test('selected text can be scored with the existing scorer', function () {
  const found = extractUrls('Is paypa1.example safe? www.paypal.com is the real one.');
  const byText = {};
  found.forEach(function (item) { byText[item.text] = scoreUrl(item.url); });
  assert.equal(byText['paypa1.example'].risky, true);
  assert.equal(byText['paypa1.example'].reasons.some(function (reason) {
    return reason.id === 'brand-impersonation';
  }), true);
  assert.equal(byText['www.paypal.com'].risky, false);
});

test('no URL found is a real empty result, not a throw', function () {
  assert.deepEqual(extractUrls('Call me maybe'), []);
  assert.doesNotThrow(function () { extractUrls(null); });
});
