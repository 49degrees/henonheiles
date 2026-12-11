import { copyFile, mkdir } from 'node:fs/promises';

const sourceDirectory = new URL('../src/', import.meta.url);
const outputDirectory = new URL('../dist/src/', import.meta.url);

await mkdir(outputDirectory, { recursive: true });
for (const filename of ['geometry.js', 'physics.js', 'orbit-lab.js']) {
  await copyFile(new URL(filename, sourceDirectory), new URL(filename, outputDirectory));
}
