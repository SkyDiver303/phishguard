// Tests for email link mismatches and sender domains. No Gmail login.

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractUrls } = require('../extension/extract.js');
const gmail = require('../extension/gmail.js');

test('a PayPal-looking label that opens somewhere else is a mismatch', function () {
  const mismatch = gmail.linkMismatch(
    'https://www.paypal.com/signin',
    'https://paypa1.example/signin',
    extractUrls
  );
  assert.ok(mismatch);
  assert.equal(mismatch.id, 'text-mismatch');
  assert.equal(mismatch.visibleHost, 'paypal.com');
  assert.equal(mismatch.realHost, 'paypa1.example');
});

test('www and the bare brand are the same site', function () {
  const mismatch = gmail.linkMismatch(
    'https://www.paypal.com/signin',
    'https://paypal.com/signin',
    extractUrls
  );
  assert.equal(mismatch, null);
});

test('a login subdomain of the same site is not a mismatch', function () {
  const mismatch = gmail.linkMismatch(
    'https://paypal.com/signin',
    'https://login.paypal.com/signin',
    extractUrls
  );
  assert.equal(mismatch, null);
});

test('ordinary link words are not a mismatch', function () {
  assert.equal(gmail.linkMismatch('Your Amazon order', 'https://www.amazon.com/', extractUrls), null);
  assert.equal(gmail.linkMismatch('Click here', 'https://paypa1.example/', extractUrls), null);
  assert.equal(gmail.linkMismatch('', 'https://example.com/', extractUrls), null);
});

test('a brand buried on another site still mismatches the label', function () {
  const mismatch = gmail.linkMismatch(
    'https://accounts.google.com',
    'https://accounts.google.com.evil.example/login',
    extractUrls
  );
  assert.ok(mismatch);
  assert.equal(mismatch.realHost, 'accounts.google.com.evil.example');
});

test('sender host is the part after the @', function () {
  assert.equal(gmail.senderHost('Security Team <security@paypa1.example>'), 'paypa1.example');
  assert.equal(gmail.senderHost('teacher@school.edu'), 'school.edu');
  assert.equal(gmail.senderHost('not an email'), '');
  assert.equal(gmail.senderHost(null), '');
});

test('the email summary counts risky links, mismatches, and the sender', function () {
  const noisy = gmail.summarizeEmail(
    [{ risky: true, mismatch: true }, { risky: false, mismatch: false }],
    { risky: true, hostname: 'www.paypa1.example', reasons: [{ title: 'This looks like a fake PayPal site' }] }
  );
  assert.equal(noisy.clean, false);
  assert.equal(noisy.riskyLinks, 1);
  assert.equal(noisy.mismatches, 1);
  assert.equal(noisy.senderHost, 'paypa1.example');
  assert.equal(noisy.senderTitle, 'This looks like a fake PayPal site');

  const calm = gmail.summarizeEmail(
    [{ risky: false, mismatch: false }],
    { risky: false, hostname: 'school.edu', reasons: [] }
  );
  assert.equal(calm.clean, true);
});
