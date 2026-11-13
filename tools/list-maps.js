import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const folder = process.argv[2];
if (!folder) {
    console.log('Please specify a folder')
    process.exit(1);
}
const files = await readdir(folder);
const maps = [];
let bytes = 0;
const pngs = files.filter(f => f.toLowerCase().endsWith('png'));
for (const file of pngs) {
    const info = await stat(path.join(folder, file));
    maps.push({ file, size: info.size });
    bytes += info.size;
}
maps.sort((a, b) => b.size - a.size);
for (const { file, size } of maps) {
    console.log(`Map: ${file} Size: ${(size / 1024 ** 2).toFixed(1)} MB`);
}
console.log(`Total GByte: ${(bytes / 1024 ** 3).toFixed(2)} GB`)
console.log(`Maps count: ${pngs.length}`);