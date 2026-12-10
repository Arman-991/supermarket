import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_FIRST_LOAD_GZIP_BYTES = 150 * 1024; // 150 KB
const DIST_DIR = resolve(process.cwd(), 'dist');
const INDEX_HTML_PATH = join(DIST_DIR, 'index.html');

if (!existsSync(INDEX_HTML_PATH)) {
  console.error('dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

const html = readFileSync(INDEX_HTML_PATH, 'utf8');

// Extract initial-load module scripts and modulepreload links from index.html
const assetPaths = new Set();

const scriptRegex = /<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>/gi;
for (const match of html.matchAll(scriptRegex)) {
  const src = match[1];
  if (src && !src.startsWith('http://') && !src.startsWith('https://')) {
    assetPaths.add(src.replace(/^\//, ''));
  }
}

const preloadRegex = /<link\b[^>]*rel=["']modulepreload["'][^>]*\bhref=["']([^"']+\.js)["'][^>]*>/gi;
for (const match of html.matchAll(preloadRegex)) {
  const href = match[1];
  if (href && !href.startsWith('http://') && !href.startsWith('https://')) {
    assetPaths.add(href.replace(/^\//, ''));
  }
}

let totalRaw = 0;
let totalGzip = 0;

console.log('First-load JS bundle budget audit (< 150 KB gzipped):');
for (const rel of assetPaths) {
  const fullPath = join(DIST_DIR, rel);
  if (!existsSync(fullPath)) {
    console.warn(`  [warn] Missing asset: ${rel}`);
    continue;
  }
  const buf = readFileSync(fullPath);
  const gz = gzipSync(buf, { level: 9 });
  totalRaw += buf.length;
  totalGzip += gz.length;
  console.log(
    `  - ${rel}: ${(buf.length / 1024).toFixed(2)} KB raw | ${(gz.length / 1024).toFixed(2)} KB gzip`
  );
}

const totalGzipKb = (totalGzip / 1024).toFixed(2);
const limitKb = (MAX_FIRST_LOAD_GZIP_BYTES / 1024).toFixed(0);
console.log(
  `Total initial JS: ${(totalRaw / 1024).toFixed(2)} KB raw | ${totalGzipKb} KB gzip (limit: ${limitKb} KB)`
);

if (totalGzip > MAX_FIRST_LOAD_GZIP_BYTES) {
  console.error(
    `FAIL: First-load gzipped JS (${totalGzipKb} KB) exceeds ${limitKb} KB budget.`
  );
  process.exit(1);
}

console.log(`PASS: First-load gzipped JS (${totalGzipKb} KB) is within the ${limitKb} KB budget.`);
