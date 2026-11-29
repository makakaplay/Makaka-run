import { readFile, writeFile } from 'node:fs/promises';

const base = new URL('../android/app/src/main/', import.meta.url);
const svg = await readFile(new URL('../public/mark.svg', import.meta.url), 'utf8');
const paths = [...svg.matchAll(/<path\s+([^>]+)\/>/g)].map(([, attrs]) => {
  const attribute = name => attrs.match(new RegExp('(?:^|\\s)' + name + '="([^"]+)"'))?.[1];
  const colors = [['fill','fillColor'],['stroke','strokeColor'],['stroke-width','strokeWidth'],['stroke-linecap','strokeLineCap']];
  const android = colors.flatMap(([key, name]) => {
    const value = attribute(key);
    return value && value !== 'none' ? ['android:' + name + '="' + value + '"'] : [];
  }).join(' ');
  return '<path android:pathData="' + attribute('d') + '" ' + android + '/>';
});
const vector = [
  '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="80dp" android:height="80dp" android:viewportWidth="80" android:viewportHeight="80">',
  '<path android:fillColor="#dbf177" android:pathData="M23,0H57Q80,0 80,23V57Q80,80 57,80H23Q0,80 0,57V23Q0,0 23,0Z"/>',
  ...paths,
  '</vector>',
].join('\n');
await writeFile(new URL('res/drawable/makaka_launcher.xml', base), vector);
const path = new URL('AndroidManifest.xml', base);
const manifest = await readFile(path, 'utf8');
await writeFile(path, manifest
  .replace(/android:icon="[^"]+"/, 'android:icon="@drawable/makaka_launcher"')
  .replace(/android:roundIcon="[^"]+"/, 'android:roundIcon="@drawable/makaka_launcher"'));
