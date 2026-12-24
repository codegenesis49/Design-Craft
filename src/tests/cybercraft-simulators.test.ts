import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['dos.html', 'malware.html'])('%s has no way to contact a network', (file) => {
  const page = readFileSync(`public/cybercraft/${file}`, 'utf8');
  expect(page).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|new Image|import\(/);
  // Nothing is loaded from another site either.
  expect(page).not.toMatch(/(?:src|href)=["']?(?:https?:)?\/\/|url\(["']?(?:https?:)?\/\//);
});
