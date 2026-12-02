#!/usr/bin/env node
'use strict';

/**
 * Brand assets from the one source icon (ADR 0011). Run after changing the icon:
 *
 *   node scripts/generate-brand-assets.js          # writes every file below
 *   node scripts/generate-brand-assets.js --check  # exit 1 if any output is missing or the wrong size
 *
 * Sources (committed): frontend/assets/brand/gambit-app-icon-1024-rounded.png (transparent corners)
 * and gambit-app-icon-1024.png (square, opaque). Outputs are committed too, so the build needs no
 * image tooling. `sharp` is resolved from frontend/node_modules (it ships with Next.js).
 * Resizing uses Lanczos with no recolouring, so the gold texture is kept as drawn.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const SOURCE_ROUNDED = path.join(FRONTEND, 'assets/brand/gambit-app-icon-1024-rounded.png');
const SOURCE_SQUARE = path.join(FRONTEND, 'assets/brand/gambit-app-icon-1024.png');

/** bg-base: the page background the share card sits on. */
const BG_BASE = '#0F1E18';
const OG_SIZE = { width: 1200, height: 630 };
const OG_ICON = 440;
const FAVICON_SIZES = [16, 32, 48];
/** Must equal SHARE_IMAGE_ALT in frontend/features/landing/siteCopy.ts (a frontend test compares them). */
const SHARE_ALT = 'Gambit: Chess, perfected. Free online chess.';

/** Every PNG output: path (from frontend/), source, size. */
const PNG_OUTPUTS = [
    { file: 'app/icon.png', source: SOURCE_ROUNDED, size: 192 },
    { file: 'app/apple-icon.png', source: SOURCE_SQUARE, size: 180 }, // iOS rounds it; must be opaque
    { file: 'public/icons/icon-192.png', source: SOURCE_ROUNDED, size: 192 },
    { file: 'public/icons/icon-512.png', source: SOURCE_ROUNDED, size: 512 },
    { file: 'public/brand/gambit-mark-128.png', source: SOURCE_ROUNDED, size: 128 }, // header badge (40px @3x)
    { file: 'public/brand/avatar-default.png', source: SOURCE_ROUNDED, size: 256 }, // default avatar
];
const OG_OUTPUTS = ['app/opengraph-image.png', 'app/twitter-image.png'];
const ICO_OUTPUT = 'app/favicon.ico';

function loadSharp() {
    return require(require.resolve('sharp', { paths: [FRONTEND] }));
}

/** PNG width/height from the IHDR chunk (no image library needed). */
function pngSize(buffer) {
    if (buffer.length < 24 || buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** An .ico holding one PNG per size (PNG-in-ICO, supported by every current browser). */
function encodeIco(pngs) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2); // type: icon
    header.writeUInt16LE(pngs.length, 4);
    const entries = [];
    let offset = 6 + 16 * pngs.length;
    for (const { size, data } of pngs) {
        const entry = Buffer.alloc(16);
        entry.writeUInt8(size >= 256 ? 0 : size, 0);
        entry.writeUInt8(size >= 256 ? 0 : size, 1);
        entry.writeUInt16LE(1, 4); // colour planes
        entry.writeUInt16LE(32, 6); // bits per pixel
        entry.writeUInt32LE(data.length, 8);
        entry.writeUInt32LE(offset, 12);
        entries.push(entry);
        offset += data.length;
    }
    return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

/** Sizes stored in an .ico, from its directory. */
function icoSizes(buffer) {
    if (buffer.length < 6 || buffer.readUInt16LE(2) !== 1) return null;
    const count = buffer.readUInt16LE(4);
    return Array.from({ length: count }, (_, i) => buffer.readUInt8(6 + 16 * i) || 256);
}

async function resized(sharp, source, size) {
    return sharp(source).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
}

async function shareCard(sharp) {
    const icon = await resized(sharp, SOURCE_ROUNDED, OG_ICON);
    return sharp({ create: { ...OG_SIZE, channels: 4, background: BG_BASE } })
        .composite([{ input: icon, gravity: 'centre' }])
        .png({ compressionLevel: 9 })
        .toBuffer();
}

function write(file, data) {
    const target = path.join(FRONTEND, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
}

async function generate() {
    const sharp = loadSharp();
    for (const { file, source, size } of PNG_OUTPUTS) write(file, await resized(sharp, source, size));
    const card = await shareCard(sharp);
    for (const file of OG_OUTPUTS) {
        write(file, card);
        write(file.replace(/\.png$/, '.alt.txt'), `${SHARE_ALT}\n`);
    }
    const icoPngs = [];
    for (const size of FAVICON_SIZES) icoPngs.push({ size, data: await resized(sharp, SOURCE_ROUNDED, size) });
    write(ICO_OUTPUT, encodeIco(icoPngs));
}

/** Problems with the committed outputs: missing files or wrong sizes. Empty when all is well. */
function check(read = (file) => fs.readFileSync(path.join(FRONTEND, file))) {
    const problems = [];
    const tryRead = (file) => {
        try {
            return read(file);
        } catch {
            problems.push(`${file} is missing`);
            return null;
        }
    };
    for (const { file, size } of PNG_OUTPUTS) {
        const data = tryRead(file);
        const dims = data && pngSize(data);
        if (data && (!dims || dims.width !== size || dims.height !== size)) problems.push(`${file} is not ${size}x${size}`);
    }
    for (const file of OG_OUTPUTS) {
        const dims = pngSize(tryRead(file) || Buffer.alloc(0));
        if (!dims || dims.width !== OG_SIZE.width || dims.height !== OG_SIZE.height) {
            problems.push(`${file} is not ${OG_SIZE.width}x${OG_SIZE.height}`);
        }
    }
    const ico = tryRead(ICO_OUTPUT);
    if (ico && JSON.stringify(icoSizes(ico)) !== JSON.stringify(FAVICON_SIZES)) {
        problems.push(`${ICO_OUTPUT} does not hold ${FAVICON_SIZES.join('/')}`);
    }
    return problems;
}

async function main(argv) {
    if (argv.includes('--check')) {
        const problems = check();
        for (const p of problems) console.error(`brand assets: ${p}`);
        return problems.length ? 1 : 0;
    }
    await generate();
    console.log('brand assets written; run with --check to verify');
    return 0;
}

if (require.main === module) {
    main(process.argv.slice(2)).then(
        (code) => process.exit(code),
        (e) => {
            console.error(e);
            process.exit(2);
        },
    );
}

module.exports = { check, encodeIco, icoSizes, pngSize, PNG_OUTPUTS, OG_OUTPUTS, FAVICON_SIZES, OG_SIZE };
