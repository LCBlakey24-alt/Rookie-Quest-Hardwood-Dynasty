import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: { VERCEL_GIT_COMMIT_SHA?: string } };

const gitRevision = process.env.VERCEL_GIT_COMMIT_SHA;
const buildReference = gitRevision && /^[a-f0-9]{40}$/i.test(gitRevision)
  ? gitRevision.slice(0, 12) : 'local build';

export default defineConfig({
  plugins: [react()],
  define: { __HARDWOOD_BUILD__: JSON.stringify(buildReference) },
});
