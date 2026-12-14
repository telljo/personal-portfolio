import { createHash } from 'node:crypto';
import { copyFile, glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const outputDirectory = fileURLToPath(new URL('../dist/personal-portfolio/browser/', import.meta.url));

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
  if (!html.startsWith(meta, offset)) {
    await writeFile(file, html.slice(0, offset) + meta + html.slice(offset));
  }
  dom.window.close();
}

// Firebase serves this file with HTTP 404 for paths without a static page.
await copyFile(join(outputDirectory, '404/index.html'), join(outputDirectory, '404.html'));
