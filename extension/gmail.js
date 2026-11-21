// Email checks that do not need Gmail's servers.
//
// linkMismatch compares the words of a link with the site it really opens.
// senderHost reads the domain after the @ in a From line.
// The page code decides where to put the banner. If Gmail's layout changes,
// these functions still work on whatever text you hand them.

(function () {
  function cleanHost(hostname) {
    let host = String(hostname || '').trim().toLowerCase();
    if (host.endsWith('.')) host = host.slice(0, -1);
    if (host.startsWith('www.')) host = host.slice(4);
    return host;
  }

  function hostsRelated(leftHost, rightHost) {
    const left = cleanHost(leftHost);
    const right = cleanHost(rightHost);
    if (!left || !right) return false;
    return left === right || left.endsWith('.' + right) || right.endsWith('.' + left);
  }

  // Only treat the text as an address when the whole label is that address.
  // "Click here" and "Your Amazon order" are not mismatches by themselves.
  function addressLabel(visibleText, extractUrls) {
    const trimmed = String(visibleText || '').replace(/\s+/g, ' ').trim();
    if (!trimmed || typeof extractUrls !== 'function') return null;
    const found = extractUrls(trimmed);
    if (found.length !== 1) return null;
    const rest = trimmed.split(found[0].text).join('').trim();
    if (rest) return null;
    return found[0];
  }

  function linkMismatch(visibleText, href, extractUrls) {
    const shown = addressLabel(visibleText, extractUrls);
    if (!shown) return null;
    let visibleHost = '';
    let realHost = '';
    try {
      visibleHost = new URL(shown.url).hostname;
      realHost = new URL(href).hostname;
    } catch (err) {
      return null;
    }
    if (hostsRelated(visibleHost, realHost)) return null;
    const shownName = cleanHost(visibleHost);
    const realName = cleanHost(realHost);
    return {
      id: 'text-mismatch',
      weight: 50,
      title: 'The link text and the real site do not match',
      detail: 'The words look like ' + shownName + ', but the link actually opens ' + realName + '. Read the real site name before you click.',
      visibleHost: shownName,
      realHost: realName,
    };
  }

  function senderHost(value) {
    const text = String(value || '').trim();
    const match = text.match(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/i);
    if (!match) return '';
    return cleanHost(match[1]);
  }

  function summarizeEmail(items, sender) {
    const list = items || [];
    const riskyLinks = list.filter(function (item) { return item.risky; }).length;
    const mismatches = list.filter(function (item) { return item.mismatch; }).length;
    const senderRisky = Boolean(sender && sender.risky);
    return {
      riskyLinks: riskyLinks,
      mismatches: mismatches,
      senderRisky: senderRisky,
      senderHost: sender && sender.hostname ? cleanHost(sender.hostname) : '',
      senderTitle: sender && sender.reasons && sender.reasons[0] ? sender.reasons[0].title : '',
      clean: !senderRisky && riskyLinks === 0 && mismatches === 0,
    };
  }

  const api = {
    cleanHost: cleanHost,
    hostsRelated: hostsRelated,
    linkMismatch: linkMismatch,
    senderHost: senderHost,
    summarizeEmail: summarizeEmail,
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  root.PhishGuardGmail = api;
})();
