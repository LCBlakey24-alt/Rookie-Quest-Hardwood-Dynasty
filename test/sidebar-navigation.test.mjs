import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { matchDayScrollTop } = await server.ssrLoadModule('/src/sidebarToggle.ts');

test('match day jump clears the live calendar at different display heights and scroll positions', () => {
  assert.equal(matchDayScrollTop(827, 0, 145), 670);
  assert.equal(matchDayScrollTop(127, 700, 145), 670);
  assert.equal(matchDayScrollTop(553, 0, 93), 448);
  assert.equal(matchDayScrollTop(98, 0, 145), 0);
});
