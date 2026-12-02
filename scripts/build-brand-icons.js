#!/usr/bin/env node
'use strict';

/**
 * Every Gambit icon, generated from the one flat brand mark (ADR 0020):
 *
 *   node scripts/build-brand-icons.js          # writes every file below
 *   node scripts/build-brand-icons.js --check  # exit 1 if an output is missing, the wrong size, or stale
 *
 * Source: frontend/assets/brand/gambit-mark.svg (a #1B3A2B rounded square with a flat gold knight).
 * Outputs are committed, so the build needs no image tooling. `sharp` is resolved from
 * frontend/node_modules (it ships with Next.js).
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const SOURCE = path.join(FRONTEND, 'assets/brand/gambit-mark.svg');

const BG_BASE = '#0F1E18';
const OG_SIZE = { width: 1200, height: 630 };
const FAVICON_SIZES = [16, 32, 48];
/** Must equal SHARE_IMAGE_ALT in frontend/features/landing/siteCopy.ts (a frontend test compares them). */
const SHARE_ALT = 'Gambit: Chess, perfected. Free online chess.';
const WORDMARK = 'Gambit · Chess, perfected.';

/** The mark as drawn (rounded corners, transparent outside). */
const ROUNDED = 'rounded';
/** Full-bleed square, same knight: iOS rounds the corners itself and needs an opaque image. */
const SQUARE = 'square';
/** Full-bleed square with the knight shrunk into the 80% safe zone of a maskable icon. */
const MASKABLE = 'maskable';

/** Every PNG output: path (from frontend/), variant, size. */
const PNG_OUTPUTS = [
    { file: 'app/icon.png', variant: ROUNDED, size: 512 },
    { file: 'app/apple-icon.png', variant: SQUARE, size: 180 },
    { file: 'public/icons/icon-192.png', variant: ROUNDED, size: 192 },
    { file: 'public/icons/icon-512.png', variant: ROUNDED, size: 512 },
    { file: 'public/icons/icon-maskable-192.png', variant: MASKABLE, size: 192 },
    { file: 'public/icons/icon-maskable-512.png', variant: MASKABLE, size: 512 },
];
const OG_OUTPUTS = ['app/opengraph-image.png', 'app/twitter-image.png'];
const ICO_OUTPUT = 'app/favicon.ico';
/** The mark served as-is for <BrandMark> (components/ui/BrandMark.tsx). */
const SVG_OUTPUT = 'public/brand/gambit-mark.svg';

/** The knight group's transform in the source, and the maskable one (scale 0.9, still centred). */
const KNIGHT_TRANSFORM = 'translate(11.6 9.8) scale(1.2)';
const MASKABLE_KNIGHT_TRANSFORM = 'translate(21.2 19.85) scale(0.9)';
const CORNERS = 'rx="22" ry="22"';

function loadSharp() {
    return require(require.resolve('sharp', { paths: [FRONTEND] }));
}

function readSource() {
    return fs.readFileSync(SOURCE, 'utf8');
}

/** The source SVG for a variant (plain string edits; the source must keep these two attributes). */
function variantSvg(svg, variant) {
    if (!svg.includes(CORNERS) || !svg.includes(KNIGHT_TRANSFORM)) {
        throw new Error(`gambit-mark.svg must keep ${CORNERS} and transform="${KNIGHT_TRANSFORM}"`);
    }
    if (variant === ROUNDED) return svg;
    const square = svg.replace(CORNERS, 'rx="0" ry="0"');
    return variant === SQUARE ? square : square.replace(KNIGHT_TRANSFORM, MASKABLE_KNIGHT_TRANSFORM);
}

/** The SVG's inner markup (between the root tags), to nest it in the share card. */
function innerSvg(svg) {
    return svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')).replace(/<!--[\s\S]*?-->/g, '');
}

/** The 1200x630 share card: the mark above the wordmark, on the page background. */
function shareCardSvg(svg) {
    const mark = 260;
    const x = (OG_SIZE.width - mark) / 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_SIZE.width}" height="${OG_SIZE.height}">
  <rect width="100%" height="100%" fill="${BG_BASE}"/>
  <svg x="${x}" y="120" width="${mark}" height="${mark}" viewBox="0 0 100 100">${innerSvg(svg)}</svg>
  <text x="50%" y="500" text-anchor="middle" fill="#F6F0E0" font-size="56" font-weight="700"
        font-family="Space Grotesk, Inter, Helvetica Neue, Arial, sans-serif">${WORDMARK}</text>
</svg>`;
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
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(pngs.length, 4);
    const entries = [];
    let offset = 6 + 16 * pngs.length;
    for (const { size, data } of pngs) {
        const entry = Buffer.alloc(16);
        entry.writeUInt8(size >= 256 ? 0 : size, 0);
        entry.writeUInt8(size >= 256 ? 0 : size, 1);
        entry.writeUInt16LE(1, 4);
        entry.writeUInt16LE(32, 6);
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

function render(sharp, svg, size) {
    return sharp(Buffer.from(svg), { density: 72 * Math.max(1, size / 100) })
        .resize(size, size)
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
    const svg = readSource();
    write(SVG_OUTPUT, svg);
    for (const { file, variant, size } of PNG_OUTPUTS) write(file, await render(sharp, variantSvg(svg, variant), size));
    const card = await sharp(Buffer.from(shareCardSvg(svg))).png({ compressionLevel: 9 }).toBuffer();
    for (const file of OG_OUTPUTS) {
        write(file, card);
        write(file.replace(/\.png$/, '.alt.txt'), `${SHARE_ALT}\n`);
    }
    const icoPngs = [];
    for (const size of FAVICON_SIZES) icoPngs.push({ size, data: await render(sharp, svg, size) });
    write(ICO_OUTPUT, encodeIco(icoPngs));
}

/** Problems with the committed outputs: missing, wrong size, or a stale SVG copy. Empty when all is well. */
function check(read = (file) => fs.readFileSync(path.join(FRONTEND, file)), source = readSource()) {
    const problems = [];
    const tryRead = (file) => {
        try {
            return read(file);
        } catch {
            problems.push(`${file} is missing`);
            return null;
        }
    };
    const copy = tryRead(SVG_OUTPUT);
    if (copy && copy.toString('utf8') !== source) problems.push(`${SVG_OUTPUT} differs from assets/brand/gambit-mark.svg`);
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
        for (const p of problems) console.error(`brand icons: ${p}`);
        return problems.length ? 1 : 0;
    }
    await generate();
    console.log('brand icons written; run with --check to verify');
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

module.exports = {
    check,
    encodeIco,
    icoSizes,
    pngSize,
    variantSvg,
    shareCardSvg,
    PNG_OUTPUTS,
    OG_OUTPUTS,
    FAVICON_SIZES,
    OG_SIZE,
    SVG_OUTPUT,
    WORDMARK,
};
