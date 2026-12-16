/**
 * Learn Visual: background service worker.
 *
 * Handles toolbar-action clicks. When the content script is already running in the tab, the
 * click is forwarded as a toggle message. Otherwise (the tab predates the current install or
 * update) the content scripts are injected on demand via activeTab + scripting and told to
 * open the player as soon as the lesson is built.
 */

/** Converts a manifest match pattern such as `https://*.example.com/docs/*` to a RegExp. */
function patternToRegExp(pattern) {
  const [, scheme, host, path] = pattern.match(/^(\*|https?):\/\/([^/]+)(\/.*)$/) || [];
  if (!scheme) return null;
  const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const hostRe = host === '*' ? '[^/]+' : host.startsWith('*.') ? `([^/]+\\.)?${esc(host.slice(2))}` : esc(host);
  const schemeRe = scheme === '*' ? 'https?' : scheme;
  return new RegExp(`^${schemeRe}://${hostRe}${esc(path).replace(/\*/g, '.*')}$`);
}

/** Pages on which the lesson player is supported: the manifest's content-script matches. */
const SUPPORTED = chrome.runtime.getManifest().content_scripts
  .flatMap((cs) => cs.matches).map(patternToRegExp).filter(Boolean);
const isSupported = (url) => SUPPORTED.some((re) => re.test(url));

/** Shows a transient "!" badge with an explanatory tooltip; cleared after four seconds. */
async function flashBadge(tabId, title) {
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#f5a524' });
  await chrome.action.setBadgeText({ tabId, text: '!' });
  await chrome.action.setTitle({ tabId, title });
  setTimeout(() => {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'Learn Visual: open interactive lesson' }).catch(() => {});
  }, 4000);
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  // Fast path: the content script is live in this tab, so delegate the toggle to it.
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'AV_TOGGLE' });
    return;
  } catch (_) {
    // sendMessage rejects when there is no receiver, i.e. the tab predates the current install.
  }

  if (!isSupported(tab.url || '')) {
    await flashBadge(tab.id, 'Learn Visual does not support this site yet. See the README for supported platforms.');
    return;
  }

  // Slow path: seed the open-on-start flag, then inject the manifest's content scripts in order.
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({
      target,
      func: () => { globalThis.AV = globalThis.AV || {}; globalThis.AV.openOnStart = true; },
    });
    await chrome.scripting.executeScript({ target, files: chrome.runtime.getManifest().content_scripts[0].js });
  } catch (err) {
    console.warn('[Learn Visual] injection failed', err);
    await flashBadge(tab.id, 'Could not start here. Refresh the page and try again.');
  }
});
