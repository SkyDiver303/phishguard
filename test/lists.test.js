// Personal lists and shared lists override the heuristic score.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { scoreUrl } = require('../extension/scorer.js');
const lists = require('../extension/lists.js');

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8'));
}

test('the repo lists and the extension copies stay identical', function () {
  assert.deepEqual(readJson('data/phishing.json'), readJson('extension/data/phishing.json'));
  assert.deepEqual(readJson('data/safe.json'), readJson('extension/data/safe.json'));
  assert.deepEqual(readJson('data/phishing.json').hosts, ['reported-phish.example']);
  assert.deepEqual(readJson('data/safe.json').hosts, ['amazom.example']);
});

test('a personal safe mark allows a lookalike the scorer would flag', function () {
  const heuristic = scoreUrl('https://paypa1.example/signin');
  assert.equal(heuristic.risky, true);
  const adjusted = lists.applyLists(heuristic, {
    userSafe: ['paypa1.example'],
    userReports: [],
    sharedSafe: [],
    sharedPhishing: [],
  });
  assert.equal(adjusted.risky, false);
  assert.equal(adjusted.listDecision, 'user-safe');
  assert.deepEqual(adjusted.reasons, []);
});

test('a personal report flags a calm address', function () {
  const heuristic = scoreUrl('https://club-news.example/weekly');
  assert.equal(heuristic.risky, false);
  const adjusted = lists.applyLists(heuristic, {
    userSafe: [],
    userReports: ['www.club-news.example'],
    sharedSafe: [],
    sharedPhishing: [],
  });
  assert.equal(adjusted.risky, true);
  assert.equal(adjusted.level, 'high');
  assert.equal(adjusted.reasons[0].id, 'user-report');
  assert.equal(lists.hostListed('login.club-news.example', ['club-news.example']), true);
});

test('personal safe wins over a personal report and the shared lists', function () {
  const heuristic = scoreUrl('https://reported-phish.example/login');
  const adjusted = lists.applyLists(heuristic, {
    userSafe: ['reported-phish.example'],
    userReports: ['reported-phish.example'],
    sharedSafe: [],
    sharedPhishing: ['reported-phish.example'],
  });
  assert.equal(adjusted.listDecision, 'user-safe');
  assert.equal(adjusted.risky, false);
});

test('a personal report wins over the shared safe list', function () {
  const heuristic = scoreUrl('https://amazom.example/deals');
  assert.equal(heuristic.risky, true);
  const adjusted = lists.applyLists(heuristic, {
    userSafe: [],
    userReports: ['amazom.example'],
    sharedSafe: ['amazom.example'],
    sharedPhishing: [],
  });
  assert.equal(adjusted.listDecision, 'user-report');
  assert.equal(adjusted.risky, true);
});

test('the shared safe list quiets a heuristic flag', function () {
  const heuristic = scoreUrl('https://amazom.example/deals');
  const adjusted = lists.applyLists(heuristic, {
    userSafe: [],
    userReports: [],
    sharedSafe: ['amazom.example'],
    sharedPhishing: ['amazom.example'],
  });
  assert.equal(adjusted.risky, false);
  assert.equal(adjusted.listDecision, 'shared-safe');
});

test('the shared phishing list flags a calm address', function () {
  const heuristic = scoreUrl('https://reported-phish.example/login');
  assert.equal(heuristic.risky, false);
  const adjusted = lists.applyLists(heuristic, {
    userSafe: [],
    userReports: [],
    sharedSafe: [],
    sharedPhishing: ['reported-phish.example'],
  });
  assert.equal(adjusted.risky, true);
  assert.equal(adjusted.reasons[0].id, 'shared-list');
});

test('adding a safe mark removes a personal report of the same host', function () {
  const next = lists.mergeEntry({
    userSafe: [],
    userReports: ['Paypa1.example'],
  }, 'safe', 'https://www.paypa1.example/signin');
  assert.deepEqual(next.userSafe, ['paypa1.example']);
  assert.deepEqual(next.userReports, []);
});

test('import adds names and lets a report win when both arrays include it', function () {
  const next = lists.importEntries({
    userSafe: ['school-portal.example'],
    userReports: [],
  }, {
    userSafe: ['club-news.example', 'reported-phish.example'],
    userReports: ['reported-phish.example'],
  });
  assert.deepEqual(next.userSafe, ['school-portal.example', 'club-news.example']);
  assert.deepEqual(next.userReports, ['reported-phish.example']);
});

test('suggesting a shared-list change opens a PhishGuard issue', function () {
  const url = lists.suggestIssueUrl('Reported-Phish.example', 'report');
  assert.equal(url.startsWith('https://github.com/SkyDiver303/phishguard/issues/new?'), true);
  assert.equal(url.includes('template=shared-list.md'), true);
  assert.equal(decodeURIComponent(url).includes('reported-phish.example'), true);
  assert.equal(decodeURIComponent(url).includes('data/phishing.json'), true);
  const safeUrl = lists.suggestIssueUrl('amazom.example', 'safe');
  assert.equal(decodeURIComponent(safeUrl).includes('data/safe.json'), true);
});
