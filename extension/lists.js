// Personal lists and the reviewed shared lists.
//
// Your own "mark as safe" always allows the site.
// Your own "report as phishing" always flags it.
// The shared safe list allows a site the heuristics would flag.
// The shared phishing list flags a site the heuristics would allow.
// Personal choices win over the shared lists. Nothing here is uploaded.

(function () {
  const USER_SAFE_KEY = 'userSafe';
  const USER_REPORT_KEY = 'userReports';
  const SUGGEST_URL = 'https://github.com/SkyDiver303/phishguard/issues/new';

  function emptyLists() {
    return {
      userSafe: [],
      userReports: [],
      sharedSafe: [],
      sharedPhishing: [],
    };
  }

  function normalizeHost(value) {
    let text = String(value || '').trim().toLowerCase();
    if (!text) return '';
    text = text.replace(/^https?:\/\//, '');
    text = text.split('/')[0].split('?')[0].split('#')[0];
    text = text.split('@').pop();
    text = text.replace(/:\d+$/, '');
    if (text.startsWith('[')) {
      const end = text.indexOf(']');
      text = end >= 0 ? text.slice(1, end) : text;
    }
    if (text.endsWith('.')) text = text.slice(0, -1);
    if (text.startsWith('www.')) text = text.slice(4);
    return text;
  }

  function uniqueHosts(entries) {
    const seen = new Set();
    const out = [];
    (entries || []).forEach(function (entry) {
      const host = normalizeHost(entry);
      if (!host || seen.has(host)) return;
      seen.add(host);
      out.push(host);
    });
    return out;
  }

  function hostListed(hostname, entries) {
    const host = normalizeHost(hostname);
    if (!host) return false;
    return uniqueHosts(entries).some(function (item) {
      return host === item || host.endsWith('.' + item);
    });
  }

  function withoutHost(entries, host) {
    const name = normalizeHost(host);
    return uniqueHosts(entries).filter(function (item) { return item !== name; });
  }

  // kind is "safe" or "report". The other personal list loses this host.
  function mergeEntry(state, kind, host) {
    const name = normalizeHost(host);
    const current = state || emptyLists();
    if (!name) {
      return {
        userSafe: uniqueHosts(current.userSafe),
        userReports: uniqueHosts(current.userReports),
      };
    }
    let userSafe = withoutHost(current.userSafe, name);
    let userReports = withoutHost(current.userReports, name);
    if (kind === 'safe') userSafe.push(name);
    else userReports.push(name);
    return { userSafe: userSafe, userReports: userReports };
  }

  function removeEntry(state, kind, host) {
    const current = state || emptyLists();
    if (kind === 'safe') {
      return {
        userSafe: withoutHost(current.userSafe, host),
        userReports: uniqueHosts(current.userReports),
      };
    }
    return {
      userSafe: uniqueHosts(current.userSafe),
      userReports: withoutHost(current.userReports, host),
    };
  }

  // Adds every hostname from a file. If one name is in both arrays, the
  // report wins because it is applied second.
  function importEntries(state, incoming) {
    let next = {
      userSafe: uniqueHosts(state && state.userSafe),
      userReports: uniqueHosts(state && state.userReports),
    };
    const data = incoming || {};
    (data.userSafe || []).forEach(function (host) {
      next = mergeEntry(next, 'safe', host);
    });
    (data.userReports || []).forEach(function (host) {
      next = mergeEntry(next, 'report', host);
    });
    return next;
  }

  function listedReason(id, title, detail) {
    return { id: id, weight: 70, title: title, detail: detail };
  }

  function forcedFlag(result, reason, decision) {
    return {
      url: result.url,
      hostname: result.hostname,
      score: 70,
      level: 'high',
      risky: true,
      reasons: [reason],
      listDecision: decision,
    };
  }

  function forcedAllow(result, decision) {
    return {
      url: result.url,
      hostname: result.hostname,
      score: 0,
      level: 'safe',
      risky: false,
      reasons: [],
      listDecision: decision,
    };
  }

  function applyLists(result, lists) {
    const state = lists || emptyLists();
    const host = result && result.hostname;
    if (!result || !host) return result;
    if (hostListed(host, state.userSafe)) return forcedAllow(result, 'user-safe');
    if (hostListed(host, state.userReports)) {
      return forcedFlag(result, listedReason(
        'user-report',
        'You reported this site',
        'This hostname is on your personal report list, saved only in this browser. Open PhishGuard options to remove it. It is not sent to a server.'
      ), 'user-report');
    }
    if (hostListed(host, state.sharedSafe)) return forcedAllow(result, 'shared-safe');
    if (hostListed(host, state.sharedPhishing)) {
      return forcedFlag(result, listedReason(
        'shared-list',
        'This site is on the shared phishing list',
        'Maintainers reviewed this hostname and shipped it with PhishGuard. It is not a live download.'
      ), 'shared-phishing');
    }
    return result;
  }

  function suggestIssueUrl(host, kind) {
    const safe = kind === 'safe';
    const listName = safe ? 'safe' : 'phishing';
    const fileName = safe ? 'data/safe.json' : 'data/phishing.json';
    const copyName = safe ? 'extension/data/safe.json' : 'extension/data/phishing.json';
    const name = normalizeHost(host) || 'hostname';
    const title = 'Shared list: ' + (safe ? 'allow ' : 'flag ') + name;
    const body = [
      '## Suggestion',
      '',
      '- Hostname: `' + name + '`',
      '- List: ' + listName,
      '- Why I think this is right:',
      '',
      '(Write one or two sentences. Say how you know. Do not paste a classmate\'s private mail.)',
      '',
      '## For maintainers',
      '',
      'Please review this before editing files. If you agree, add the hostname to `' + fileName + '` and to `' + copyName + '`.',
      'The extension does not add it by itself. Do not merge a joke report about a real person\'s site.',
      '',
    ].join('\n');
    return SUGGEST_URL
      + '?template=shared-list.md'
      + '&title=' + encodeURIComponent(title)
      + '&body=' + encodeURIComponent(body);
  }

  function loadUser() {
    return new Promise(function (resolve) {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
        resolve({ userSafe: [], userReports: [] });
        return;
      }
      chrome.storage.local.get([USER_SAFE_KEY, USER_REPORT_KEY], function (data) {
        resolve({
          userSafe: (data && data[USER_SAFE_KEY]) || [],
          userReports: (data && data[USER_REPORT_KEY]) || [],
        });
      });
    });
  }

  function saveUser(state) {
    return new Promise(function (resolve) {
      const payload = {};
      payload[USER_SAFE_KEY] = uniqueHosts(state.userSafe);
      payload[USER_REPORT_KEY] = uniqueHosts(state.userReports);
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
        resolve(payload);
        return;
      }
      chrome.storage.local.set(payload, function () { resolve(payload); });
    });
  }

  // One save at a time. Two quick clicks must not overwrite each other.
  let writeChain = Promise.resolve();
  function enqueueWrite(task) {
    const run = writeChain.then(task, task);
    writeChain = run.then(function () {}, function () {});
    return run;
  }

  function addUserHost(kind, host) {
    return enqueueWrite(function () {
      return loadUser().then(function (state) {
        return saveUser(mergeEntry(state, kind, host));
      });
    });
  }

  function removeUserHost(kind, host) {
    return enqueueWrite(function () {
      return loadUser().then(function (state) {
        return saveUser(removeEntry(state, kind, host));
      });
    });
  }

  function importUserHosts(incoming) {
    return enqueueWrite(function () {
      return loadUser().then(function (state) {
        return saveUser(importEntries(state, incoming));
      });
    });
  }

  function loadShared() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getURL) {
      return Promise.resolve({ sharedSafe: [], sharedPhishing: [] });
    }
    function read(path) {
      return fetch(chrome.runtime.getURL(path)).then(function (response) {
        if (!response.ok) throw new Error('missing');
        return response.json();
      }).then(function (data) {
        return (data && data.hosts) || [];
      }).catch(function () {
        return [];
      });
    }
    return Promise.all([
      read('data/safe.json'),
      read('data/phishing.json'),
    ]).then(function (pair) {
      return { sharedSafe: pair[0], sharedPhishing: pair[1] };
    });
  }

  function loadAll() {
    return Promise.all([loadUser(), loadShared()]).then(function (pair) {
      return {
        userSafe: pair[0].userSafe,
        userReports: pair[0].userReports,
        sharedSafe: pair[1].sharedSafe,
        sharedPhishing: pair[1].sharedPhishing,
      };
    });
  }

  const api = {
    emptyLists: emptyLists,
    normalizeHost: normalizeHost,
    hostListed: hostListed,
    mergeEntry: mergeEntry,
    removeEntry: removeEntry,
    importEntries: importEntries,
    applyLists: applyLists,
    suggestIssueUrl: suggestIssueUrl,
    loadUser: loadUser,
    saveUser: saveUser,
    addUserHost: addUserHost,
    removeUserHost: removeUserHost,
    importUserHosts: importUserHosts,
    loadShared: loadShared,
    loadAll: loadAll,
    USER_SAFE_KEY: USER_SAFE_KEY,
    USER_REPORT_KEY: USER_REPORT_KEY,
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  root.PhishGuardLists = api;
})();
