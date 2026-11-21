// Options page: add, view, remove, export, and import personal lists.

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
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Remove';
    remove.addEventListener('click', function () {
      listsApi.removeUserHost(kind, host).then(function () {
        setStatus('Removed ' + host + '.');
        reload();
      });
    });
    item.append(name, remove);
    list.appendChild(item);
  });
}

function reload() {
  return listsApi.loadUser().then(function (state) {
    renderHosts('report-list', state.userReports, 'report');
    renderHosts('safe-list', state.userSafe, 'safe');
    return state;
  });
}

document.getElementById('add-form').addEventListener('submit', function (event) {
  event.preventDefault();
  const input = document.getElementById('add-host');
  const kind = document.getElementById('add-kind').value;
  const normalized = listsApi.normalizeHost(input.value);
  if (!normalized || normalized.indexOf('.') === -1) {
    setStatus('Enter a site name such as paypa1.example or https://paypa1.example/login.');
    return;
  }
  listsApi.addUserHost(kind, normalized).then(function () {
    input.value = '';
    setStatus(kind === 'safe'
      ? 'Added ' + normalized + ' to your safe list. It will be allowed.'
      : 'Added ' + normalized + ' to your report list. It will be flagged.');
    reload();
  });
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
    setStatus('Downloaded phishguard-your-lists.json. That file stays on this computer until you move it.');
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
  setStatus('PhishGuard could not read your lists.');
});
