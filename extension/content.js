// PhishGuard content script.
//
// Runs on each web page. It scores every link, highlights risky ones, explains
// why in a tooltip, and asks before a risky link opens. New links added later
// (Gmail and other single-page apps) are picked up by a MutationObserver.
//
// scorer.js loads first and sets globalThis.PhishGuardScorer.

(function () {
  const scorer = globalThis.PhishGuardScorer;
  if (!scorer || typeof scorer.scoreUrl !== 'function') return;

  let activeLists = {
    userSafe: [],
    userReports: [],
    sharedSafe: [],
    sharedPhishing: [],
  };

  function scoreWithLists(url, raw) {
    const heuristic = scorer.scoreUrl(url, raw);
    const listsApi = globalThis.PhishGuardLists;
    if (!listsApi) return heuristic;
    return listsApi.applyLists(heuristic, activeLists);
  }

  const WIDGET_CSS = [
    ':host { all: initial; }',
    '[hidden] { display: none !important; }',
    '* { box-sizing: border-box; }',
    '.tip, .dialog {',
    '  font: 16px/1.45 "Segoe UI", system-ui, sans-serif;',
    '  color: #1c1917;',
    '}',
    '.tip {',
    '  position: fixed;',
    '  z-index: 2147483646;',
    '  max-width: 320px;',
    '  padding: 10px 12px;',
    '  background: #fff;',
    '  border: 2px solid #12355b;',
    '  border-radius: 10px;',
    '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);',
    '  pointer-events: none;',
    '}',
    '.tip h2 { margin: 0 0 4px; font-size: 15px; color: #12355b; }',
    '.tip .level { margin: 0 0 4px; font-size: 13px; font-weight: 700; }',
    '.tip .level.high { color: #9f1239; }',
    '.tip .level.caution { color: #9a3412; }',
    '.tip .host { margin: 0 0 6px; font-weight: 700; word-break: break-all; }',
    '.tip ul { margin: 0; padding-left: 18px; }',
    '.tip li { margin: 0 0 4px; }',
    '.backdrop {',
    '  position: fixed;',
    '  inset: 0;',
    '  z-index: 2147483647;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  padding: 16px;',
    '  background: rgba(28, 25, 23, 0.55);',
    '}',
    '.dialog {',
    '  width: min(480px, 100%);',
    '  max-height: min(80vh, 640px);',
    '  overflow: auto;',
    '  padding: 18px 18px 16px;',
    '  background: #fff;',
    '  border-radius: 14px;',
    '  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);',
    '}',
    '.dialog h2 { margin: 0 0 6px; font-size: 22px; color: #12355b; }',
    '.dialog .lead { margin: 0 0 10px; }',
    '.dialog .kicker { margin: 0; font-size: 13px; color: #57534e; }',
    '.dialog .host { margin: 2px 0 8px; font-size: 22px; font-weight: 750; word-break: break-all; }',
    '.dialog .url { margin: 0 0 10px; font-family: ui-monospace, Consolas, monospace; font-size: 12px; word-break: break-all; color: #44403c; }',
    '.dialog ul { margin: 0 0 14px; padding-left: 18px; }',
    '.dialog li { margin: 0 0 8px; }',
    '.dialog strong { display: block; }',
    '.actions { display: flex; gap: 8px; flex-wrap: wrap; }',
    '.actions button {',
    '  min-height: 44px;',
    '  padding: 8px 14px;',
    '  border-radius: 8px;',
    '  font: inherit;',
    '  font-weight: 700;',
    '  cursor: pointer;',
    '}',
    '.go-back { border: 0; background: #12355b; color: #fff; }',
    '.open { border: 2px solid #9a3412; background: #fff; color: #9a3412; }',
    'button:focus-visible { outline: 3px solid #ffd166; outline-offset: 2px; }',
    '.check-card {',
    '  position: fixed;',
    '  right: 16px;',
    '  bottom: 16px;',
    '  z-index: 2147483646;',
    '  width: min(380px, calc(100vw - 24px));',
    '  max-height: min(70vh, 520px);',
    '  overflow: auto;',
    '  padding: 14px 14px 12px;',
    '  background: #fff;',
    '  color: #1c1917;',
    '  border: 3px solid #12355b;',
    '  border-radius: 14px;',
    '  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.24);',
    '  font: 16px/1.45 "Segoe UI", system-ui, sans-serif;',
    '  pointer-events: auto;',
    '}',
    '.check-card h2 { margin: 0 28px 6px 0; font-size: 18px; color: #12355b; }',
    '.check-card .close {',
    '  position: absolute;',
    '  top: 8px;',
    '  right: 8px;',
    '  min-height: 36px;',
    '  border: 0;',
    '  background: transparent;',
    '  color: #12355b;',
    '  font: inherit;',
    '  font-weight: 700;',
    '  cursor: pointer;',
    '}',
    '.check-card article { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid #e7e5e4; }',
    '.check-card .level { margin: 0; font-size: 13px; font-weight: 700; }',
    '.check-card .level.high { color: #9f1239; }',
    '.check-card .level.caution { color: #9a3412; }',
    '.check-card .level.safe { color: #166534; }',
    '.check-card .host { margin: 2px 0; font-weight: 700; word-break: break-all; }',
    '.check-card .url { margin: 0; font-family: ui-monospace, Consolas, monospace; font-size: 12px; word-break: break-all; color: #44403c; }',
    '.check-card ul { margin: 6px 0 0; padding-left: 18px; }',
    '.check-card li { margin: 0 0 6px; }',
  ].join('\n');

  const host = document.createElement('div');
  host.id = 'phishguard-root';
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('top', '0', 'important');
  host.style.setProperty('left', '0', 'important');
  host.style.setProperty('width', '0', 'important');
  host.style.setProperty('height', '0', 'important');
  host.style.setProperty('overflow', 'visible', 'important');
  host.style.setProperty('z-index', '2147483647', 'important');
  host.style.setProperty('pointer-events', 'none', 'important');

  const shadow = host.attachShadow({ mode: 'open' });
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(WIDGET_CSS);
    shadow.adoptedStyleSheets = [sheet];
  } catch (err) {
    const style = document.createElement('style');
    style.textContent = WIDGET_CSS;
    shadow.appendChild(style);
  }

  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  shadow.appendChild(tip);

  const checkCard = document.createElement('div');
  checkCard.className = 'check-card';
  checkCard.hidden = true;
  checkCard.setAttribute('role', 'dialog');
  checkCard.setAttribute('aria-label', 'PhishGuard selection check');
  shadow.appendChild(checkCard);

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  backdrop.hidden = true;
  const dialog = document.createElement('div');
  dialog.className = 'dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'phishguard-dialog-title');
  backdrop.appendChild(dialog);
  shadow.appendChild(backdrop);
  // The dialog must receive clicks even though the host ignores them.
  backdrop.style.pointerEvents = 'auto';

  let scanTimer = null;
  let activeLink = null;
  let returnFocus = null;

  function ensureUi() {
    if (!host.isConnected) {
      (document.documentElement || document.body).appendChild(host);
    }
  }

  function elementFrom(target) {
    if (!target) return null;
    if (target.nodeType === 1) return target;
    return target.parentElement || null;
  }

  function flaggedLink(target) {
    const el = elementFrom(target);
    if (!el || !el.closest) return null;
    return el.closest('a.phishguard-flagged');
  }

  // Anchors and lightly marked plain-text addresses both use this class.
  function markedItem(target) {
    const el = elementFrom(target);
    if (!el || !el.closest) return null;
    return el.closest('.phishguard-flagged');
  }

  function clearMark(anchor) {
    anchor.classList.remove('phishguard-flagged', 'phishguard-high', 'phishguard-caution');
    delete anchor.dataset.phishguardScore;
    delete anchor.dataset.phishguardLevel;
    delete anchor.dataset.phishguardReasons;
    delete anchor.dataset.phishguardHostname;
    delete anchor.dataset.phishguardList;
    anchor.removeAttribute('aria-description');
  }

  function scoreAnchor(anchor) {
    if (!anchor || anchor.closest && anchor.closest('#phishguard-root')) return;
    const absolute = anchor.href || '';
    const raw = anchor.getAttribute('href') || '';
    if (!absolute) {
      clearMark(anchor);
      return;
    }
    let result = scoreWithLists(absolute, raw);
    result = withMismatch(anchor, result);
    if (!result.risky) {
      clearMark(anchor);
      return;
    }
    rememberResult(anchor, result);
  }

  function readReasons(anchor) {
    try {
      const parsed = JSON.parse(anchor.dataset.phishguardReasons || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function collectFindings() {
    const all = [];
    document.querySelectorAll('a.phishguard-flagged').forEach(function (anchor) {
      all.push({
        href: anchor.href,
        text: (anchor.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
        hostname: anchor.dataset.phishguardHostname || '',
        score: Number(anchor.dataset.phishguardScore || 0),
        level: anchor.dataset.phishguardLevel || 'caution',
        reasons: readReasons(anchor),
        listDecision: anchor.dataset.phishguardList || '',
      });
    });
    all.sort(function (a, b) { return b.score - a.score; });
    return {
      count: all.length,
      hasHigh: all.some(function (item) { return item.level === 'high'; }),
      findings: all.slice(0, 40),
      truncated: all.length > 40,
    };
  }

  function report(payload) {
    try {
      const sent = chrome.runtime.sendMessage({
        type: 'phishguard-report',
        count: payload.count,
        hasHigh: payload.hasHigh,
        findings: payload.findings,
        truncated: payload.truncated,
      });
      if (sent && typeof sent.catch === 'function') sent.catch(function () {});
    } catch (err) {
      // The extension was reloaded. Refresh the page to reconnect.
    }
  }

  function rememberResult(el, result) {
    el.classList.add('phishguard-flagged');
    el.classList.toggle('phishguard-high', result.level === 'high');
    el.classList.toggle('phishguard-caution', result.level !== 'high');
    el.dataset.phishguardScore = String(result.score);
    el.dataset.phishguardLevel = result.level;
    el.dataset.phishguardHostname = result.hostname || '';
    el.dataset.phishguardReasons = JSON.stringify(result.reasons || []);
    el.dataset.phishguardList = result.listDecision || '';
    const summary = (result.reasons || []).map(function (item) { return item.title; }).join('. ');
    el.setAttribute('aria-description', 'PhishGuard warning. ' + summary);
  }

  function markPlainText() {
    const extractor = globalThis.PhishGuardExtract;
    if (!extractor || !document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || node.nodeValue.trim().length < 4) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || !parent.closest) return NodeFilter.FILTER_REJECT;
        if (parent.closest('a, script, style, textarea, noscript, .phishguard-plain, #phishguard-root')) {
          return NodeFilter.FILTER_REJECT;
        }
        if (parent.isContentEditable || parent.closest('[contenteditable="true"]')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    let current = walker.nextNode();
    while (current && nodes.length < 200) {
      nodes.push(current);
      current = walker.nextNode();
    }
    let wraps = 0;
    nodes.forEach(function (node) {
      if (wraps >= 40) return;
      const extracted = extractor.extractUrls(node.nodeValue);
      const risky = [];
      extracted.forEach(function (item) {
        const result = scoreWithLists(item.url);
        if (result.risky) risky.push({ text: item.text, result: result });
      });
      if (!risky.length || !node.parentNode) return;
      const text = node.nodeValue;
      const ranges = [];
      risky.forEach(function (item) {
        const start = text.toLowerCase().indexOf(item.text.toLowerCase());
        if (start < 0) return;
        ranges.push({ start: start, end: start + item.text.length, item: item });
      });
      ranges.sort(function (a, b) { return a.start - b.start; });
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      ranges.forEach(function (range) {
        if (range.start < cursor) return;
        if (range.start > cursor) fragment.appendChild(document.createTextNode(text.slice(cursor, range.start)));
        const span = document.createElement('span');
        span.className = 'phishguard-plain';
        span.textContent = text.slice(range.start, range.end);
        rememberResult(span, range.item.result);
        fragment.appendChild(span);
        cursor = range.end;
      });
      if (cursor < text.length) fragment.appendChild(document.createTextNode(text.slice(cursor)));
      node.parentNode.replaceChild(fragment, node);
      wraps += 1;
    });
  }

  function hideCheckCard() {
    checkCard.hidden = true;
    checkCard.replaceChildren();
  }

  function appendReasons(list, reasons) {
    (reasons || []).forEach(function (item) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = item.title || 'Suspicious link';
      li.appendChild(strong);
      if (item.detail) {
        const detail = document.createElement('div');
        detail.textContent = item.detail;
        li.appendChild(detail);
      }
      list.appendChild(li);
    });
  }

  function showCheckCard(text) {
    ensureUi();
    hideTip();
    const extractor = globalThis.PhishGuardExtract;
    const found = extractor ? extractor.extractUrls(text) : [];
    checkCard.replaceChildren();

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.textContent = 'Close';
    close.addEventListener('click', hideCheckCard);

    const title = document.createElement('h2');
    title.textContent = 'PhishGuard check';
    checkCard.append(close, title);

    if (!found.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No URL found in the selected text. Try selecting a full link or a site name such as paypa1.example.';
      checkCard.appendChild(empty);
    } else {
      const intro = document.createElement('p');
      intro.textContent = found.length === 1
        ? '1 address found in the selection.'
        : found.length + ' addresses found in the selection.';
      checkCard.appendChild(intro);
      found.forEach(function (item) {
        const result = scoreWithLists(item.url);
        const article = document.createElement('article');
        const level = document.createElement('p');
        level.className = 'level ' + (result.risky ? result.level : 'safe');
        level.textContent = !result.risky ? 'Looks OK' : result.level === 'high' ? 'High risk' : 'Caution';
        const hostLine = document.createElement('p');
        hostLine.className = 'host';
        hostLine.textContent = result.hostname || item.text;
        const urlLine = document.createElement('p');
        urlLine.className = 'url';
        urlLine.textContent = item.text;
        article.append(level, hostLine, urlLine);
        if (result.risky && result.reasons.length) {
          const list = document.createElement('ul');
          appendReasons(list, result.reasons);
          article.appendChild(list);
        } else if (!result.risky) {
          const note = document.createElement('p');
          note.textContent = 'No heuristic red flag on this address. That does not prove it is safe.';
          article.appendChild(note);
        }
        checkCard.appendChild(article);
      });
    }

    checkCard.hidden = false;
    close.focus();
  }

  function withMismatch(anchor, result) {
    const gmail = globalThis.PhishGuardGmail;
    const extractor = globalThis.PhishGuardExtract;
    if (!gmail || !extractor || !result) return result;
    if (result.listDecision === 'user-safe' || result.listDecision === 'shared-safe') return result;
    const mismatch = gmail.linkMismatch(anchor.textContent || '', anchor.href, extractor.extractUrls);
    if (!mismatch) return result;
    const reasons = (result.reasons || []).concat([mismatch]);
    const score = Math.max(result.score || 0, mismatch.weight);
    let level = 'safe';
    if (score >= 45) level = 'high';
    else if (score >= 30) level = 'caution';
    return {
      url: result.url,
      hostname: result.hostname,
      score: score,
      level: level,
      risky: true,
      reasons: reasons,
      listDecision: result.listDecision || '',
      mismatch: true,
    };
  }

  function emailRoot() {
    const mock = document.querySelector('[data-phishguard-email]');
    if (location.hostname !== 'mail.google.com' && !mock) return null;
    const selectors = [
      '[data-phishguard-email]',
      'div.a3s.aiL',
      'div.a3s',
      '[role="main"] [data-message-id]',
      '[role="main"] [data-legacy-message-id]',
    ];
    for (let i = 0; i < selectors.length; i++) {
      try {
        const found = document.querySelector(selectors[i]);
        if (found) return found;
      } catch (err) {
        // Ignore a selector this browser does not understand.
      }
    }
    return null;
  }

  function senderText(el) {
    if (!el) return '';
    return el.getAttribute('data-phishguard-sender')
      || el.getAttribute('email')
      || el.getAttribute('data-hovercard-id')
      || el.textContent
      || '';
  }

  function readSenderHost() {
    const gmail = globalThis.PhishGuardGmail;
    if (!gmail) return '';
    const root = emailRoot();
    const texts = [];
    if (root) {
      texts.push(root.getAttribute('data-phishguard-sender') || '');
      try {
        root.querySelectorAll('[data-phishguard-sender], span[email], [data-hovercard-id], span.gD').forEach(function (el) {
          texts.push(senderText(el));
        });
      } catch (err) {
        // Keep going. A selector miss is not fatal.
      }
      const parent = root.parentElement;
      if (parent) {
        try {
          parent.querySelectorAll('span[email], [data-hovercard-id], [data-phishguard-sender]').forEach(function (el) {
            texts.push(senderText(el));
          });
        } catch (err) {
          // Ignore.
        }
      }
    }
    for (let i = 0; i < texts.length; i++) {
      const host = gmail.senderHost(texts[i]);
      if (host) return host;
    }
    return '';
  }

  function renderEmailBanner(root, summary) {
    let banner = root.querySelector('#phishguard-email-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'phishguard-email-banner';
      root.insertBefore(banner, root.firstChild);
    }
    const shadow = banner.shadowRoot || banner.attachShadow({ mode: 'open' });
    shadow.replaceChildren();
    const box = document.createElement('div');
    box.style.display = 'block';
    box.style.margin = '0 0 12px';
    box.style.padding = '12px 14px';
    box.style.borderRadius = '10px';
    box.style.font = '16px/1.45 system-ui, sans-serif';
    box.style.color = '#1c1917';
    box.style.background = summary.clean ? '#ecfdf3' : '#fff1f2';
    box.style.border = summary.clean ? '2px solid #166534' : '2px solid #9f1239';

    const title = document.createElement('strong');
    title.textContent = 'PhishGuard checked this email';
    title.style.display = 'block';
    title.style.marginBottom = '4px';
    box.appendChild(title);

    if (summary.clean) {
      const line = document.createElement('p');
      line.style.margin = '0';
      line.textContent = 'No risky sender and no risky links showed up. That does not prove the message is safe.';
      box.appendChild(line);
    } else {
      const list = document.createElement('ul');
      list.style.margin = '6px 0 0';
      list.style.paddingLeft = '18px';
      function addItem(text) {
        const li = document.createElement('li');
        li.textContent = text;
        list.appendChild(li);
      }
      if (summary.senderRisky) {
        addItem('The sender address ' + summary.senderHost + ' looks risky'
          + (summary.senderTitle ? ' (' + summary.senderTitle + ').' : '.'));
      }
      if (summary.riskyLinks) {
        addItem(summary.riskyLinks === 1
          ? '1 link in this email looks risky.'
          : summary.riskyLinks + ' links in this email look risky.');
      }
      if (summary.mismatches) {
        addItem(summary.mismatches === 1
          ? '1 link shows a different site than it opens.'
          : summary.mismatches + ' links show a different site than they open.');
      }
      box.appendChild(list);
    }
    shadow.appendChild(box);
  }

  function updateEmailBanner() {
    try {
      const root = emailRoot();
      if (!root || !globalThis.PhishGuardGmail) {
        const stale = document.getElementById('phishguard-email-banner');
        if (stale) stale.remove();
        return;
      }
      const items = [];
      root.querySelectorAll('a[href]').forEach(function (anchor) {
        const reasons = anchor.dataset.phishguardReasons || '';
        items.push({
          risky: anchor.classList.contains('phishguard-flagged'),
          mismatch: reasons.indexOf('text-mismatch') !== -1,
        });
      });
      const hostName = readSenderHost();
      const sender = hostName ? scoreWithLists('https://' + hostName + '/') : null;
      const summary = globalThis.PhishGuardGmail.summarizeEmail(items, sender);
      renderEmailBanner(root, summary);
    } catch (err) {
      // Gmail changes its page often. Outlines on links still work without the banner.
    }
  }

  function scanAll() {
    ensureUi();
    document.querySelectorAll('a[href]').forEach(scoreAnchor);
    markPlainText();
    updateEmailBanner();
    const payload = collectFindings();
    report(payload);
    return payload;
  }

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanAll, 200);
  }

  function fillTip(anchor) {
    const reasons = readReasons(anchor);
    const level = anchor.dataset.phishguardLevel === 'high' ? 'high' : 'caution';
    tip.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = 'PhishGuard';
    const levelLine = document.createElement('p');
    levelLine.className = 'level ' + level;
    levelLine.textContent = level === 'high' ? 'High risk' : 'Caution';
    const hostLine = document.createElement('p');
    hostLine.className = 'host';
    hostLine.textContent = anchor.dataset.phishguardHostname || anchor.hostname || '';
    const list = document.createElement('ul');
    reasons.forEach(function (item) {
      const li = document.createElement('li');
      li.textContent = item.title || 'Suspicious link';
      list.appendChild(li);
    });
    tip.append(title, levelLine, hostLine, list);
  }

  function showTip(anchor) {
    if (backdrop.hidden === false) return;
    fillTip(anchor);
    tip.hidden = false;
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let top = rect.bottom + 8;
    let left = Math.min(rect.left, window.innerWidth - tipRect.width - 12);
    if (left < 8) left = 8;
    if (top + tipRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - tipRect.height - 8);
    }
    tip.style.top = top + 'px';
    tip.style.left = left + 'px';
  }

  function hideTip() {
    tip.hidden = true;
  }

  function closeModal() {
    backdrop.hidden = true;
    activeLink = null;
    if (returnFocus && returnFocus.focus) returnFocus.focus();
    returnFocus = null;
  }

  function openAnyway(link) {
    link.dataset.phishguardBypass = 'yes';
    closeModal();
    if (link.getAttribute('target') === '_blank') {
      window.open(link.href, '_blank', 'noopener,noreferrer');
      delete link.dataset.phishguardBypass;
      return;
    }
    link.click();
  }

  function showModal(link) {
    hideTip();
    activeLink = link;
    returnFocus = link;
    const reasons = readReasons(link);
    const level = link.dataset.phishguardLevel === 'high' ? 'high' : 'caution';
    dialog.replaceChildren();

    const title = document.createElement('h2');
    title.id = 'phishguard-dialog-title';
    title.textContent = level === 'high'
      ? 'PhishGuard stopped this click'
      : 'PhishGuard wants a closer look';

    const lead = document.createElement('p');
    lead.className = 'lead';
    lead.textContent = level === 'high'
      ? 'This link looks risky. You can go back, or open it if you are sure.'
      : 'This link has a caution, not a definite scam. Read the clues, then decide.';

    const kicker = document.createElement('p');
    kicker.className = 'kicker';
    kicker.textContent = 'Real site name';

    const hostLine = document.createElement('p');
    hostLine.className = 'host';
    hostLine.textContent = link.dataset.phishguardHostname || link.hostname || '';

    const urlLine = document.createElement('p');
    urlLine.className = 'url';
    urlLine.textContent = link.href;

    const list = document.createElement('ul');
    if (!reasons.length) {
      const li = document.createElement('li');
      li.textContent = 'This link was flagged, but the reasons could not be read. Go back unless you trust it.';
      list.appendChild(li);
    }
    reasons.forEach(function (item) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = item.title || 'Suspicious link';
      const detail = document.createElement('span');
      detail.textContent = item.detail || '';
      li.append(strong, detail);
      list.appendChild(li);
    });

    const actions = document.createElement('div');
    actions.className = 'actions';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'go-back';
    back.textContent = 'Go back';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'open';
    open.textContent = 'Open it anyway';
    actions.append(back, open);

    dialog.append(title, lead, kicker, hostLine, urlLine, list, actions);
    backdrop.hidden = false;
    back.focus();

    back.addEventListener('click', function () {
      closeModal();
    });
    open.addEventListener('click', function () {
      if (activeLink) openAnyway(activeLink);
    });
  }

  function onActivate(event) {
    if (event.type === 'keydown' && event.key !== 'Enter') return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const targetLink = flaggedLink(event.target);
    const link = targetLink || (event.type === 'keydown' ? flaggedLink(document.activeElement) : null);
    if (!link) return;
    if (link.dataset.phishguardBypass === 'yes') {
      delete link.dataset.phishguardBypass;
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    showModal(link);
  }

  document.addEventListener('click', onActivate, true);
  document.addEventListener('auxclick', onActivate, true);
  document.addEventListener('keydown', onActivate, true);

  document.addEventListener('mouseover', function (event) {
    if (event.target === host) return;
    const link = markedItem(event.target);
    if (link) showTip(link);
    else hideTip();
  }, true);

  document.addEventListener('focusin', function (event) {
    const link = markedItem(event.target);
    if (link) showTip(link);
  }, true);

  document.addEventListener('focusout', function (event) {
    const link = markedItem(event.target);
    if (link) hideTip();
  }, true);

  shadow.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !checkCard.hidden) {
      event.preventDefault();
      hideCheckCard();
      return;
    }
    if (backdrop.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = dialog.querySelectorAll('button');
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const active = shadow.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  backdrop.addEventListener('click', function (event) {
    if (event.target === backdrop) closeModal();
  });

  const observer = new MutationObserver(function (mutations) {
    let interesting = false;
    for (let i = 0; i < mutations.length && !interesting; i++) {
      const mutation = mutations[i];
      if (mutation.type === 'attributes') {
        interesting = true;
        break;
      }
      const nodes = [];
      mutation.addedNodes.forEach(function (node) { nodes.push(node); });
      mutation.removedNodes.forEach(function (node) { nodes.push(node); });
      for (let n = 0; n < nodes.length; n++) {
        const node = nodes[n];
        if (node === host) continue;
        if (node.nodeType === 1 && node.id === 'phishguard-email-banner') continue;
        if (node.nodeType === 1 && node.classList && node.classList.contains('phishguard-plain')) continue;
        if (node.nodeType !== 1) continue;
        interesting = true;
        break;
      }
    }
    if (interesting) scheduleScan();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['href'],
  });

  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (!message) return;
    if (message.type === 'phishguard-check-text') {
      showCheckCard(message.text || '');
      sendResponse({ ok: true });
      return;
    }
    if (message.type !== 'phishguard-rescan') return;
    sendResponse(scanAll());
  });

  function refreshLists() {
    const listsApi = globalThis.PhishGuardLists;
    if (!listsApi || typeof listsApi.loadAll !== 'function') {
      scanAll();
      return Promise.resolve();
    }
    return listsApi.loadAll().then(function (lists) {
      activeLists = lists;
      scanAll();
    }).catch(function () {
      scanAll();
    });
  }

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (!changes.userSafe && !changes.userReports) return;
      refreshLists();
    });
  }

  refreshLists();
})();
