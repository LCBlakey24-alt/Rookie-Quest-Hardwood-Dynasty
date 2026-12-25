/** Explicit isolated build. Does not alter or publish the ordinary game. */
import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..');
await build({root,configFile:false,publicDir:false,esbuild:{jsx:'automatic'},build:{outDir:resolve(here,'.build/ui'),emptyOutDir:true,rollupOptions:{input:resolve(here,'index.html')}}});
await build({root,configFile:false,publicDir:false,build:{ssr:resolve(root,'src/game/sharedLeagueWorld.ts'),outDir:resolve(here,'.build/engine'),emptyOutDir:true}});
