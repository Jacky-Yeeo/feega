import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const { version } = JSON.parse(readFileSync(here('manifest.json'), 'utf8'));
const ZIP = here(`feega-studio-chrome-${version}.zip`);

execFileSync('node', [here('build.mjs')], { stdio: 'inherit' });
rmSync(ZIP, { force: true });
execFileSync('zip', ['-r', '-X', ZIP, '.'], { cwd: here('dist/'), stdio: 'inherit' });
console.log(ZIP);
