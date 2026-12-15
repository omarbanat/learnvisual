// Clicking the toolbar icon toggles the interactive lesson on the current tab.
const ACADEMY = /^https:\/\/portswigger\.net\/web-security\//;

async function flashBadge(tabId, title) {
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#f5a524' });
  await chrome.action.setBadgeText({ tabId, text: '!' });
  await chrome.action.setTitle({ tabId, title });
  setTimeout(() => {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'LearnVisual: open interactive lesson' }).catch(() => {});
  }, 4000);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  // 1. The content script is already on the page: just toggle.
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'AV_TOGGLE' });
    return;
  } catch (_) {
    // No content script: the tab was opened before the extension was installed or reloaded.
  }

  if (!ACADEMY.test(tab.url || '')) {
    await flashBadge(tab.id, 'Open a Web Security Academy page (portswigger.net/web-security/…) first');
    return;
  }

  // 2. Inject it now and ask it to open as soon as it is ready.
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({
      target,
      func: () => { globalThis.AV = globalThis.AV || {}; globalThis.AV.openOnStart = true; },
    });
    await chrome.scripting.executeScript({ target, files: chrome.runtime.getManifest().content_scripts[0].js });
  } catch (err) {
    console.warn('[LearnVisual] injection failed', err);
    await flashBadge(tab.id, 'Could not start here. Refresh the page and try again.');
  }
});
