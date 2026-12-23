// Draws the two pictures Steam wants for each achievement (earned and locked, 256 x 256) and the table to copy into
// Steamworks, from the game's own list. The symbols are the Lucide icons the game already uses (ISC licence).
//   node scripts/steam_achievement_icons.mjs     needs Playwright with Chromium
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as lucide from 'lucide-react';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const out = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'packaging/steam');
const symbols = {
  FIRST_WIN: 'ClipboardCheck', COACHED_WIN: 'Megaphone', ONE_POINT_WIN: 'Ruler', OVERTIME_WIN: 'Timer', COMEBACK_WIN: 'Undo2',
  BIG_WIN: 'Zap', TEN_STRAIGHT: 'TrendingUp', THIRTY_POINTS: 'Flame', TRIPLE_DOUBLE: 'Layers', FIRST_DEAL: 'Handshake',
  ACADEMY_GRADUATE: 'GraduationCap', ARENA_UPGRADE: 'Building2', TOP_OF_TABLE: 'ListOrdered', PLAYOFF_WIN: 'Swords', CHAMPIONS: 'Trophy',
  BACK_TO_BACK: 'Repeat2', FIVE_TITLES: 'Crown', PROMOTED: 'ChevronsUp', SECOND_CLUB: 'Briefcase', HUNDRED_WINS: 'Medal',
  TEN_SEASONS: 'Armchair', SOLO_DEBUT: 'Shirt', SOLO_THIRTY: 'Star',
};
const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, watch: null, ws: false }, logLevel: 'error' });
const { achievements } = await vite.ssrLoadModule('/src/game/achievements.ts');
await vite.close();
mkdirSync(path.join(out, 'achievements'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
for (const { id } of achievements) for (const earned of [true, false]) {
  const symbol = lucide[symbols[id]];
  if (!symbol) throw new Error(`No symbol for ${id}`);
  const colour = earned ? '#f97316' : '#7d8894';
  await page.setContent(`<body style="margin:0;width:256px;height:256px;display:grid;place-items:center;color:${earned ? '#fff1dc' : colour};
    background:radial-gradient(circle at 50% 42%, ${earned ? '#3a2413' : '#1b232c'}, ${earned ? '#0f161e' : '#10161d'} 72%);box-shadow:inset 0 -14px ${colour}">
    ${renderToStaticMarkup(createElement(symbol, { size: 148, strokeWidth: 1.75 }))}</body>`);
  await page.screenshot({ path: path.join(out, 'achievements', `${id}${earned ? '' : '_locked'}.png`) });
}
await browser.close();
writeFileSync(path.join(out, 'ACHIEVEMENTS.md'), `# Achievements to enter in Steamworks

Made by \`scripts/steam_achievement_icons.mjs\` from the game's own list. Copy the API name exactly: the game unlocks achievements by that name, so it must not change once the game is on sale. The pictures are in \`achievements/\`: \`NAME.png\` when earned, \`NAME_locked.png\` before that.

| API name | Name | Description |
| --- | --- | --- |
${achievements.map(({ id, name, goal }) => `| \`${id}\` | ${name} | ${goal} |`).join('\n')}
`);
