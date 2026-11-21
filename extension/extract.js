// Pull web addresses out of selected text.
//
// A full link (https://...) is kept as written. A bare name such as
// paypa1.example is checked as https://paypa1.example/ so the scorer can
// read it. We do not invent an "http" clue just because the selection
// left the scheme off.

(function () {
  // Endings we treat as a bare domain. Full http(s) links are accepted
  // even when the ending is not in this set. Leaving out "md" and "js"
  // avoids marking readme.md and node.js.
  const BARE_TLDS = {
    com: 1, org: 1, net: 1, edu: 1, gov: 1, mil: 1, int: 1, info: 1, biz: 1,
    io: 1, me: 1, co: 1, us: 1, uk: 1, de: 1, fr: 1, es: 1, it: 1, nl: 1,
    ca: 1, au: 1, nz: 1, jp: 1, br: 1, mx: 1, in: 1, ru: 1, cn: 1, kr: 1,
    se: 1, no: 1, fi: 1, dk: 1, pl: 1, ch: 1, at: 1, be: 1, pt: 1, ie: 1,
    za: 1, sg: 1, hk: 1, tw: 1, ar: 1, cl: 1,
    app: 1, dev: 1, xyz: 1, top: 1, site: 1, online: 1, shop: 1, store: 1,
    ly: 1, cc: 1, to: 1, gl: 1,
    tk: 1, ml: 1, ga: 1, cf: 1, gq: 1, zip: 1, mov: 1,
    example: 1, invalid: 1, test: 1,
  };

  function trimTail(token) {
    return String(token || '').replace(/[)\].,;:!?]+$/g, '');
  }

  function overlaps(ranges, start, end) {
    for (let i = 0; i < ranges.length; i++) {
      if (start < ranges[i][1] && end > ranges[i][0]) return true;
    }
    return false;
  }

  function bareTldOk(host) {
    const labels = String(host || '').toLowerCase().split('.');
    const tld = labels[labels.length - 1];
    return Boolean(BARE_TLDS[tld]);
  }

  // Returns [{ text, url }] in the order they appear. `text` is what the
  // person highlighted. `url` is safe to pass to scoreUrl().
  function extractUrls(input) {
    const raw = String(input || '');
    const found = [];
    const seen = new Set();
    const covered = [];

    function add(text, url, start, end) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch (err) {
        return;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      const key = parsed.href;
      if (seen.has(key)) return;
      seen.add(key);
      covered.push([start, end]);
      found.push({ text: text, url: parsed.href });
    }

    const urlPattern = /https?:\/\/[^\s<>"']+/gi;
    let match;
    while ((match = urlPattern.exec(raw))) {
      const token = trimTail(match[0]);
      if (!token) continue;
      add(token, token, match.index, match.index + match[0].length);
    }

    // Bare domains, plus an optional path so bit.ly/example stays one item.
    const domainPattern = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?:\/[^\s<>"']*)?/gi;
    while ((match = domainPattern.exec(raw))) {
      if (overlaps(covered, match.index, match.index + match[0].length)) continue;
      const token = trimTail(match[0]);
      const host = token.split('/')[0];
      if (!bareTldOk(host)) continue;
      add(token, 'https://' + token, match.index, match.index + match[0].length);
    }

    found.sort(function (a, b) {
      return raw.toLowerCase().indexOf(a.text.toLowerCase()) - raw.toLowerCase().indexOf(b.text.toLowerCase());
    });
    return found;
  }

  const api = {
    extractUrls: extractUrls,
    BARE_TLDS: BARE_TLDS,
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  root.PhishGuardExtract = api;
})();
