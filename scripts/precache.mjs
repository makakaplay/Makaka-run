import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const output = new URL('../dist/', import.meta.url);
const files = [];
async function walk(folder, prefix = '') {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = prefix + entry.name;
    if (entry.isDirectory()) await walk(new URL(entry.name + '/', folder), path + '/');
    else if (path !== 'sw.js') files.push(path);
  }
}
await walk(output);
files.sort();
const worker = new URL('sw.js', output);
const source = await readFile(worker, 'utf8');
const hash = createHash('sha256').update(source);
for (const path of files) {
  hash.update(path);
  hash.update(await readFile(new URL(path, output)));
}
await writeFile(worker, source.replace('__MAKAKA_CACHE__', 'makaka-run:' + hash.digest('hex').slice(0,16))
  .replace('/* __MAKAKA_FILES__ */ []', JSON.stringify(files)));
console.log('Precached files:', files.length);
