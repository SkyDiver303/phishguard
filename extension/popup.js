// Popup for the current tab. It asks the content script to rescan, then
// shows the same reasons the page tooltip uses.

const main = document.getElementById('main');
const page = document.getElementById('page');
const rescan = document.getElementById('rescan');
const optionsButton = document.getElementById('options');
const pageActions = document.getElementById('page-actions');
let currentHost = '';

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function add(parent, tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function pageLabel(tab) {
  if (!tab || !tab.url) return 'This page';
    try {
    const url = new URL(tab.url);
    if (url.protocol === 'file:') {
      currentHost = '';
      return 'A file on this computer';
    }
    currentHost = url.hostname || '';
    return currentHost || tab.url;
  } catch (err) {
    currentHost = '';
    return 'This page';
  }
}

function showNote(text) {
  clear(main);
  add(main, 'p', 'note', text);
}

function render(payload) {
  clear(main);
  const count = Number(payload && payload.count) || 0;
  if (!count) {
    const box = add(main, 'p', 'empty');
    add(box, 'strong', '', 'No risky links found on this page.');
    box.appendChild(document.createTextNode(
      'PhishGuard did not see a heuristic red flag on the links it could read. That does not prove the page is safe. Still think before you click.'
    ));
    return;
  }

  const summary = add(main, 'p', 'summary');
  summary.textContent = count === 1
    ? '1 link on this page looks risky.'
    : count + ' links on this page look risky.';

  const findings = payload.findings || [];
  findings.forEach(function (finding) {
    const card = add(main, 'article', 'card ' + (finding.level === 'high' ? 'high' : 'caution'));
    add(card, 'span', 'badge', finding.level === 'high' ? 'High risk' : 'Caution');
    add(card, 'p', 'host', finding.hostname || 'Unknown site');
    const href = finding.href || '';
    const text = (finding.text || '').trim();
    // Skip the link text when it is just the address again.
    if (text && text !== href) add(card, 'p', 'text', text);
    add(card, 'p', 'url', href);
    add(card, 'p', 'score', 'Clue score: ' + (finding.score || 0) + ' (30 flags a link, 45 is high risk)');
    if (finding.listDecision === 'user-report') add(card, 'p', 'list-note', 'On your report list.');
    if (finding.listDecision === 'shared-phishing') add(card, 'p', 'list-note', 'On the shared phishing list.');
    const actions = add(card, 'div', 'row-actions');
    const reportButton = add(actions, 'button', 'mini', 'Report as phishing');
    reportButton.type = 'button';
    reportButton.addEventListener('click', function () { markHost('report', finding.hostname); });
    const safeButton = add(actions, 'button', 'mini secondary', 'Mark as safe');
    safeButton.type = 'button';
    safeButton.addEventListener('click', function () { markHost('safe', finding.hostname); });
    const list = add(card, 'ul', 'reasons');
    (finding.reasons || []).forEach(function (item) {
      const li = document.createElement('li');
      add(li, 'strong', '', item.title || 'Suspicious link');
      add(li, 'span', '', item.detail || '');
      list.appendChild(li);
    });
  });

  if (payload.truncated) {
    add(main, 'p', 'note', 'Showing the first ' + findings.length + ' links. The badge counts all ' + count + '.');
  }
}

async function markHost(kind, host) {
  const listsApi = globalThis.PhishGuardLists;
  if (!listsApi || !host) return;
  await listsApi.addUserHost(kind, host);
  refresh();
}

function renderPageActions() {
  pageActions.replaceChildren();
  if (!currentHost) {
    pageActions.hidden = true;
    return;
  }
  pageActions.hidden = false;
  const reportButton = add(pageActions, 'button', 'mini', 'Report this site');
  reportButton.type = 'button';
  reportButton.addEventListener('click', function () { markHost('report', currentHost); });
  const safeButton = add(pageActions, 'button', 'mini secondary', 'Mark this site safe');
  safeButton.type = 'button';
  safeButton.addEventListener('click', function () { markHost('safe', currentHost); });
}

async function refresh() {
  page.textContent = 'Checking this page…';
  let tab;
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = tabs[0];
  } catch (err) {
    showNote('PhishGuard could not see the current tab.');
    return;
  }

  page.textContent = pageLabel(tab);
  renderPageActions();
  if (!tab || tab.id == null) {
    showNote('Open a normal web page, then click the PhishGuard icon.');
    return;
  }

  try {
    const payload = await chrome.tabs.sendMessage(tab.id, { type: 'phishguard-rescan' });
    if (!payload) throw new Error('empty');
    render(payload);
  } catch (err) {
    showNote('PhishGuard cannot read this page. Refresh it once after you install the extension. Chrome also blocks extensions on special pages such as chrome:// and the Chrome Web Store. For a file opened from your computer, turn on “Allow access to file URLs” on the PhishGuard card. The easier practice option is npm run test-page, then open http://localhost:8765/test/test-page.html.');
  }
}

rescan.addEventListener('click', function () {
  refresh();
});

optionsButton.addEventListener('click', function () {
  chrome.runtime.openOptionsPage();
});

refresh();
