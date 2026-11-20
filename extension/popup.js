// Popup for the current tab. It asks the content script to rescan, then
// shows the same reasons the page tooltip uses.

const main = document.getElementById('main');
const page = document.getElementById('page');
const rescan = document.getElementById('rescan');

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
    if (url.protocol === 'file:') return 'A file on this computer';
    return url.hostname || tab.url;
  } catch (err) {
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

refresh();
