import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'child_process';

/**
 * Derives the smaller web icons from public/pwa-512x512.png (the master icon,
 * transparent background). Needs ImageMagick (`convert`); skips quietly
 * without it, since the generated files are committed.
 *
 * favicon.png must stay small: browsers and Lighthouse fetch it on every
 * first visit (it used to be a 600 KB, 391 px image).
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const targetDir = path.join(__dirname, '../public');
const sourcePath = path.join(targetDir, 'pwa-512x512.png');

// Background for the maskable icon: the PomoZen brand slate. Launchers crop
// maskable icons to a circle/squircle, so the logo sits inside the 80% safe zone.
const MASKABLE_BG = '#21333f';

const files = [
    { name: 'favicon.png', size: 48 },
    { name: 'pwa-192x192.png', size: 192 },
    { name: 'apple-touch-icon.png', size: 180, background: '#ffffff' },
];

console.log('Generating web icons from pwa-512x512.png...');

if (!fs.existsSync(sourcePath)) {
    console.error('public/pwa-512x512.png is missing; nothing to generate.');
    process.exit(0);
}

const run = (cmd, name) => {
    try {
        execSync(cmd, { stdio: 'ignore' });
        console.log(`Generated: ${name} (${fs.statSync(path.join(targetDir, name)).size} bytes)`);
    } catch (error) {
        console.error(`Could not generate ${name} (is ImageMagick installed?):`, error.message);
    }
};

files.forEach(({ name, size, background }) => {
    const out = path.join(targetDir, name);
    const bg = background ? `-background "${background}" -flatten` : '';
    run(`convert "${sourcePath}" -resize ${size}x${size} ${bg} -strip "${out}"`, name);
});

const maskable = path.join(targetDir, 'pwa-maskable-512x512.png');
run(
    `convert -size 512x512 xc:"${MASKABLE_BG}" \\( "${sourcePath}" -resize 360x360 \\) -gravity center -composite -strip "${maskable}"`,
    'pwa-maskable-512x512.png'
);
