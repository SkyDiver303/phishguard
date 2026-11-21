// Personal lists override the heuristic score. There is no shared list.

const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreUrl } = require('../extension/scorer.js');
const lists = require('../extension/lists.js');

test('a personal safe mark allows a lookalike the scorer would flag', function () {
  const heuristic = scoreUrl('https://paypa1.example/signin');
  assert.equal(heuristic.risky, true);
  const adjusted = lists.applyLists(heuristic, {
    userSafe: ['paypa1.example'],
    userReports: [],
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
  });
  assert.equal(adjusted.risky, true);
  assert.equal(adjusted.level, 'high');
  assert.equal(adjusted.reasons[0].id, 'user-report');
  assert.match(adjusted.reasons[0].detail, /chrome\.storage\.local/);
  assert.equal(lists.hostListed('login.club-news.example', ['club-news.example']), true);
});

test('personal safe wins when the same host is also on the report list', function () {
  const heuristic = scoreUrl('https://club-news.example/weekly');
  const adjusted = lists.applyLists(heuristic, {
    userSafe: ['club-news.example'],
    userReports: ['club-news.example'],
  });
  assert.equal(adjusted.listDecision, 'user-safe');
  assert.equal(adjusted.risky, false);
});

test('a pasted link is stored as a hostname', function () {
  assert.equal(lists.normalizeHost('https://www.Paypa1.example/signin?x=1'), 'paypa1.example');
  assert.equal(lists.normalizeHost('security@paypa1.example'), 'paypa1.example');
});

test('adding a safe mark removes a personal report of the same host', function () {
  const next = lists.mergeEntry({
    userSafe: [],
    userReports: ['Paypa1.example'],
  }, 'safe', 'https://www.paypa1.example/signin');
  assert.deepEqual(next.userSafe, ['paypa1.example']);
  assert.deepEqual(next.userReports, []);
});

test('typing a site onto the report list removes it from the safe list', function () {
  const next = lists.mergeEntry({
    userSafe: ['club-news.example'],
    userReports: [],
  }, 'report', 'club-news.example');
  assert.deepEqual(next.userReports, ['club-news.example']);
  assert.deepEqual(next.userSafe, []);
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

test('remove drops only the list you chose', function () {
  const next = lists.removeEntry({
    userSafe: ['club-news.example'],
    userReports: ['paypa1.example'],
  }, 'report', 'https://paypa1.example/login');
  assert.deepEqual(next.userReports, []);
  assert.deepEqual(next.userSafe, ['club-news.example']);
});

test('the list helper does not offer a shared list or a GitHub suggestion', function () {
  assert.equal(lists.suggestIssueUrl, undefined);
  assert.equal(lists.loadShared, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(lists.emptyLists(), 'sharedPhishing'), false);
});
