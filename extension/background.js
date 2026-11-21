// PhishGuard background service worker.
//
// The content script counts risky links on a page and sends that count here.
// This file sets the badge, the right-click menu, and personal list saves.

importScripts('lists.js');

const STORAGE_PREFIX = 'tab:';

function storageKey(tabId) {
  return STORAGE_PREFIX + tabId;
}

function badgeText(count) {
  if (!count) return '';
  if (count > 99) return '99+';
  return String(count);
}

function applyBadge(tabId, payload) {
  const count = Number(payload && payload.count) || 0;
  const hasHigh = Boolean(payload && payload.hasHigh);
  const text = badgeText(count);
  const color = count === 0 ? '#000000' : hasHigh ? '#9f1239' : '#9a3412';
  const title = count === 0
    ? 'PhishGuard: no risky links found'
    : 'PhishGuard: ' + count + (count === 1 ? ' risky link' : ' risky links');

  chrome.action.setBadgeText({ tabId: tabId, text: text });
  chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: color });
  if (chrome.action.setBadgeTextColor) {
    chrome.action.setBadgeTextColor({ tabId: tabId, color: '#ffffff' });
  }
  chrome.action.setTitle({ tabId: tabId, title: title });

  const record = {};
  record[storageKey(tabId)] = {
    count: count,
    hasHigh: hasHigh,
    findings: (payload && payload.findings) || [],
    truncated: Boolean(payload && payload.truncated),
    updatedAt: Date.now(),
  };
  chrome.storage.session.set(record).catch(function () {});
}

function clearBadge(tabId) {
  chrome.action.setBadgeText({ tabId: tabId, text: '' });
  chrome.action.setTitle({ tabId: tabId, title: 'PhishGuard' });
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || message.type !== 'phishguard-report') return;
  const tabId = sender.tab && sender.tab.id;
  if (tabId == null) return;
  applyBadge(tabId, message);
  sendResponse({ ok: true });
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  chrome.storage.session.remove(storageKey(tabId)).catch(function () {});
});

// Drop a stale count while a new page is loading. The content script reports
// again when the new page can be scanned.
chrome.tabs.onUpdated.addListener(function (tabId, info) {
  if (info.status === 'loading') clearBadge(tabId);
});

function installMenus() {
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: 'phishguard-check-selection',
      title: 'Check with PhishGuard',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: 'phishguard-report-link',
      title: 'Report as phishing',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'phishguard-safe-link',
      title: 'Mark as safe',
      contexts: ['link'],
    });
  });
}

chrome.runtime.onInstalled.addListener(function () {
  chrome.action.setBadgeText({ text: '' });
  installMenus();
});

installMenus();

function tellTab(tab, message) {
  if (!tab || tab.id == null) return;
  const sent = chrome.tabs.sendMessage(tab.id, message);
  if (sent && typeof sent.catch === 'function') sent.catch(function () {});
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (!info) return;
  if (info.menuItemId === 'phishguard-check-selection') {
    tellTab(tab, {
      type: 'phishguard-check-text',
      text: info.selectionText || '',
    });
    return;
  }
  if (info.menuItemId !== 'phishguard-report-link' && info.menuItemId !== 'phishguard-safe-link') return;
  const listsApi = globalThis.PhishGuardLists;
  if (!listsApi) return;
  const kind = info.menuItemId === 'phishguard-safe-link' ? 'safe' : 'report';
  listsApi.addUserHost(kind, info.linkUrl || '').then(function () {
    tellTab(tab, { type: 'phishguard-rescan' });
  });
});
