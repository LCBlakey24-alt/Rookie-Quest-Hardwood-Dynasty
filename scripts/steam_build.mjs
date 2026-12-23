// Writes the SteamPipe script that uploads the packaged game. It never uploads by itself and never sets a build live.
//   node scripts/steam_build.mjs            a rehearsal: Steam checks everything and uploads nothing
//   node scripts/steam_build.mjs --upload   a real upload, from a clean commit
// Run it after `npm run pack:win:details` (and `npm run pack:linux`) in desktop/. The App ID and depots are in desktop/steam.json.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const builds = {
  windows: { folder: 'win-unpacked', program: 'Hardwood Champions.exe' },
  linux: { folder: 'linux-unpacked', program: 'hardwood-champions' },
};
const isId = id => Number.isSafeInteger(id) && id > 0;

/** What is wrong with a packaged folder, as sentences. Files that must never reach players are named. */
export function folderProblems(folder, program) {
  if (!existsSync(path.join(folder, program))) return [`${path.join(folder, program)} is missing. Package the game first.`];
  const files = readdirSync(folder, { recursive: true }).map(name => String(name).split(path.sep).join('/'));
  return [
    ...(files.includes('resources/web/index.html') ? [] : ['The game itself (resources/web/index.html) is missing.']),
    ...files.filter(name => /(^|\/)(steam_appid\.txt|\.env[^/]*|.*\.(pdb|hdcareer|hdsave))$/i.test(name)).map(name => `${name} must not be uploaded.`),
  ];
}

export function appBuild({ appId, depots, release, description, upload }) {
  const quote = text => `"${String(text).replaceAll('\\', '\\\\').replaceAll('"', "'")}"`;
  return [
    '"AppBuild"', '{',
    `\t"AppID" ${quote(appId)}`,
    `\t"Desc" ${quote(description)}`,
    `\t"Preview" "${upload ? 0 : 1}"`,
    `\t"ContentRoot" ${quote(release)}`,
    `\t"BuildOutput" ${quote(path.join(release, 'steam', 'output'))}`,
    '\t"Depots"', '\t{',
    ...depots.flatMap(({ id, folder }) => [
      `\t\t${quote(id)}`, '\t\t{', '\t\t\t"FileMapping"', '\t\t\t{',
      `\t\t\t\t"LocalPath" ${quote(folder + '/*')}`, '\t\t\t\t"DepotPath" "."', '\t\t\t\t"recursive" "1"',
      '\t\t\t}', '\t\t}']),
    '\t}', '}', '',
  ].join('\n');
}

export function prepare({ root, upload, dirty, commit }) {
  const config = JSON.parse(readFileSync(path.join(root, 'desktop/steam.json'), 'utf8'));
  const { version } = JSON.parse(readFileSync(path.join(root, 'desktop/package.json'), 'utf8'));
  const release = path.join(root, 'desktop/release');
  const chosen = Object.entries(builds).filter(([name]) => isId(config.depots?.[name]));
  const problems = [
    ...(isId(config.appId) ? [] : ['desktop/steam.json has no App ID yet. Steamworks gives you one when the app is created.']),
    ...(chosen.length ? [] : ['desktop/steam.json has no depot ID yet. They are under SteamPipe, Depots in Steamworks.']),
    ...chosen.flatMap(([, { folder, program }]) => folderProblems(path.join(release, folder), program)),
    ...(upload && dirty ? ['There are uncommitted changes. Commit them first, so the uploaded build can be found again.'] : []),
  ];
  if (problems.length) return { problems };
  const script = appBuild({ appId: config.appId, release, upload, description: `${version} ${commit}`,
    depots: chosen.map(([name, { folder }]) => ({ id: config.depots[name], folder })) });
  return { problems, script, file: path.join(release, 'steam', `app_build_${config.appId}.vdf`) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const upload = process.argv.includes('--upload');
  const { problems, script, file } = prepare({ root, upload, dirty: git('status', '--porcelain') !== '', commit: git('rev-parse', '--short', 'HEAD') });
  if (problems.length) {
    console.error(problems.map(problem => `- ${problem}`).join('\n'));
    process.exitCode = 1;
  } else {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, script);
    console.log(`${upload ? 'Upload' : 'Rehearsal'} script: ${file}\nRun it with the Steamworks SDK's steamcmd, signed in with your build account:\n`
      + `  steamcmd +login YOUR_BUILD_ACCOUNT +run_app_build "${file}" +quit\nThen choose who gets the build on the app's Builds page in Steamworks.`);
  }
}
