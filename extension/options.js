// Options page: view, remove, export, and import personal lists.
// Suggesting a shared-list change only opens a GitHub issue.

const listsApi = globalThis.PhishGuardLists;
const statusLine = document.getElementById('status');

function setStatus(text) {
  statusLine.textContent = text;
}

function renderHosts(listId, hosts, kind) {
  const list = document.getElementById(listId);
  list.replaceChildren();
  if (!hosts.length) {
    const item = document.createElement('li');
    item.textContent = 'None yet.';
    list.appendChild(item);
    return;
  }
  hosts.forEach(function (host) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'host';
    name.textContent = host;
    item.appendChild(name);
    if (kind) {
      const actions = document.createElement('div');
      actions.className = 'actions';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'secondary';
      remove.textContent = 'Remove';
      remove.addEventListener('click', function () {
        listsApi.removeUserHost(kind, host).then(reload);
      });
      const suggest = document.createElement('button');
      suggest.type = 'button';
      suggest.textContent = 'Suggest for the shared list';
      suggest.addEventListener('click', function () {
        window.open(listsApi.suggestIssueUrl(host, kind), '_blank', 'noopener');
      });
      actions.append(remove, suggest);
      item.appendChild(actions);
    }
    list.appendChild(item);
  });
}

function reload() {
  return Promise.all([listsApi.loadUser(), listsApi.loadShared()]).then(function (pair) {
    renderHosts('report-list', pair[0].userReports, 'report');
    renderHosts('safe-list', pair[0].userSafe, 'safe');
    renderHosts('shared-phish', pair[1].sharedPhishing, '');
    renderHosts('shared-safe', pair[1].sharedSafe, '');
    return pair[0];
  });
}

document.getElementById('suggest-form').addEventListener('submit', function (event) {
  event.preventDefault();
  const host = document.getElementById('suggest-host').value;
  const kind = document.getElementById('suggest-kind').value;
  const normalized = listsApi.normalizeHost(host);
  if (!normalized || !normalized.includes('.')) {
    setStatus('Enter a hostname such as paypa1.example.');
    return;
  }
  window.open(listsApi.suggestIssueUrl(normalized, kind), '_blank', 'noopener');
  setStatus('A GitHub issue draft opened. A maintainer still has to review it.');
});

document.getElementById('export').addEventListener('click', function () {
  listsApi.loadUser().then(function (state) {
    const blob = new Blob([JSON.stringify({
      userSafe: state.userSafe,
      userReports: state.userReports,
    }, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'phishguard-your-lists.json';
    link.click();
    URL.revokeObjectURL(link.href);
    setStatus('Downloaded phishguard-your-lists.json. That file stays on this computer until you share it.');
  });
});

document.getElementById('import').addEventListener('change', function (event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    let data;
    try {
      data = JSON.parse(String(reader.result || ''));
    } catch (err) {
      setStatus('That file is not JSON.');
      return;
    }
    if (!data || (!Array.isArray(data.userSafe) && !Array.isArray(data.userReports))) {
      setStatus('That file needs userSafe and userReports arrays.');
      return;
    }
    listsApi.importUserHosts(data).then(function () {
      setStatus('Imported. Names already on a list were kept. A name in both arrays was saved as a report.');
      reload();
    });
  };
  reader.readAsText(file);
  event.target.value = '';
});

reload().catch(function () {
  setStatus('PhishGuard could not read the lists.');
});
