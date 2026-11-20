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

  function clearMark(anchor) {
    anchor.classList.remove('phishguard-flagged', 'phishguard-high', 'phishguard-caution');
    delete anchor.dataset.phishguardScore;
    delete anchor.dataset.phishguardLevel;
    delete anchor.dataset.phishguardReasons;
    delete anchor.dataset.phishguardHostname;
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
    const result = scorer.scoreUrl(absolute, raw);
    if (!result.risky) {
      clearMark(anchor);
      return;
    }
    anchor.classList.add('phishguard-flagged');
    anchor.classList.toggle('phishguard-high', result.level === 'high');
    anchor.classList.toggle('phishguard-caution', result.level !== 'high');
    anchor.dataset.phishguardScore = String(result.score);
    anchor.dataset.phishguardLevel = result.level;
    anchor.dataset.phishguardHostname = result.hostname || '';
    anchor.dataset.phishguardReasons = JSON.stringify(result.reasons || []);
    const summary = (result.reasons || []).map(function (item) { return item.title; }).join('. ');
    anchor.setAttribute('aria-description', 'PhishGuard warning. ' + summary);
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

  function scanAll() {
    ensureUi();
    document.querySelectorAll('a[href]').forEach(scoreAnchor);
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
    const link = flaggedLink(event.target);
    if (link) showTip(link);
    else hideTip();
  }, true);

  document.addEventListener('focusin', function (event) {
    const link = flaggedLink(event.target);
    if (link) showTip(link);
  }, true);

  document.addEventListener('focusout', function (event) {
    const link = flaggedLink(event.target);
    if (link) hideTip();
  }, true);

  shadow.addEventListener('keydown', function (event) {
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
    if (!message || message.type !== 'phishguard-rescan') return;
    sendResponse(scanAll());
  });

  scanAll();
})();
