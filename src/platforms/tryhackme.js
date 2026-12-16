/**
 * Learn Visual platform: TryHackMe rooms.
 *
 * Room tasks are expandable panels loaded by the page's app. Only tasks that are open are in
 * the page, so open the tasks you want before starting the player. Selectors are unverified
 * (rooms need a session); detection falls back to the densest block of prose.
 */
AV.registerPlatform({
  id: 'tryhackme',
  name: 'TryHackMe',
  hosts: ['tryhackme.com'],
  path: /^\/(room|r\/room|module|path|r\/path)\//,
  container: ['[data-testid="task-list"]', '#taskContent', '.room-content', '[class*="TaskContent"]'],
  title: ['[data-testid="room-title"]', '#title', 'h1'],
  skip: '[class*="answer"], [class*="Answer"], [class*="hint"]',
  callout: '[class*="note"], .alert',
});
