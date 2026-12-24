import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { version } from './package.json';
import steam from './desktop/steam.json';

declare const process: { env: { VERCEL_GIT_COMMIT_SHA?: string; GITHUB_SHA?: string } };

const gitRevision = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA;
const buildReference = gitRevision && /^[a-f0-9]{40}$/i.test(gitRevision)
  ? gitRevision.slice(0, 12) : 'local build';

// `--mode demo` builds the demo. The small file tells the desktop shell which edition it is opening, so the two cannot disagree.
export default defineConfig(({ mode }) => {
  const edition = mode === 'demo' ? 'demo' : 'full';
  return {
    plugins: [react(), {
      name: 'hardwood-edition',
      generateBundle() { this.emitFile({ type: 'asset', fileName: 'edition.json', source: JSON.stringify({ edition }) + '\n' }); },
    }],
    define: {
      __HARDWOOD_BUILD__: JSON.stringify(buildReference), __HARDWOOD_VERSION__: JSON.stringify(version),
      __HARDWOOD_EDITION__: JSON.stringify(edition), __HARDWOOD_STEAM_APP__: JSON.stringify(steam.appId),
    },
  };
});
