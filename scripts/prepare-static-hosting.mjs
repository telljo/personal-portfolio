import { createHash } from 'node:crypto';
import { copyFile, glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const outputDirectory = fileURLToPath(new URL('../dist/personal-portfolio/browser/', import.meta.url));

// Match the responsive image in the rendered route, including its size hints.
function imagePreload(document) {
  const image = document.querySelector('img[fetchpriority="high"]');
  if (!image) return '';
  const link = document.createElement('link');
  link.rel = 'preload';
  link.setAttribute('as', 'image');
  link.setAttribute('href', image.getAttribute('src'));
  for (const hint of ['srcset', 'sizes']) {
    if (image.hasAttribute(hint)) link.setAttribute('image' + hint, image.getAttribute(hint));
  }
  return link.outerHTML;
}

// Angular adds different hydration and event replay scripts to each prerendered page.
// Hash the final HTML and insert the policy before any script, without reserializing it.
for await (const path of glob('**/*.html', { cwd: outputDirectory })) {
  const file = join(outputDirectory, path);
  const html = await readFile(file, 'utf8');
  const dom = new JSDOM(html, { includeNodeLocations: true });
  const { document } = dom.window;
  const hashes = new Set();
  for (const script of document.querySelectorAll('script:not([src])')) {
    if (script.type === 'application/json' || script.type === 'application/ld+json') continue;
    const hash = createHash('sha256').update(script.textContent).digest('base64');
    hashes.add(`'sha256-${hash}'`);
  }
  const offset = dom.nodeLocation(document.head)?.startTag.endOffset;
  if (!offset) throw new Error(`Missing <head> in ${path}`);
  const policy = ["script-src 'self'", ...hashes].join(' ');
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  let output = html;
  const preload = imagePreload(document);
  if (preload && !html.includes(preload)) {
    // The browser needs the base URL and viewport to choose the right image.
    const viewport = document.querySelector('meta[name="viewport"]');
    const end = viewport && dom.nodeLocation(viewport)?.endOffset;
    if (!end) throw new Error(`Missing viewport in ${path}`);
    output = html.slice(0, end) + preload + html.slice(end);
  }
  if (!output.startsWith(meta, offset)) {
    output = output.slice(0, offset) + meta + output.slice(offset);
  }
  if (output !== html) await writeFile(file, output);
  dom.window.close();
}

// Firebase serves this file with HTTP 404 for paths without a static page.
await copyFile(join(outputDirectory, '404/index.html'), join(outputDirectory, '404.html'));
