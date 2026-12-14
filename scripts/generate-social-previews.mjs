import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { SITE_ALTERNATE_NAME, SOCIAL_PREVIEWS } from '../src/app/seo.ts';

// Generate once when the design or copy changes. Normal builds just copy the JPEGs.
const output = 'public/social';
await mkdir(output, { recursive: true });
const dataURL = async (file, type) => `data:${type};base64,${await readFile(file, 'base64')}`;
const font = name => dataURL(
  `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`, 'font/woff2'
);
const photo = await dataURL('src/assets/Images/new-profile-960.webp', 'image/webp');
const logo = await dataURL('src/assets/Images/logo.webp', 'image/webp');
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
    <style>
      @font-face { font-family: Space; src: url(${await font('space-grotesk')}); font-weight: 300 700 }
      @font-face { font-family: Source; src: url(${await font('source-sans-3')}); font-weight: 200 900 }
      body { margin: 0; display: grid; grid-template-columns: 708px 492px;
        background: linear-gradient(#17292d, #111415); color: #e1e3e4; font-family: Source }
      main { padding: 0 0 62px 68px; display: grid; grid-template-rows: 1fr auto }
      section { align-self: center; margin-top: 44px }
      h1 { font: 500 86px/1.1 Space; letter-spacing: -.04em; margin: 0 0 26px; white-space: nowrap }
      h1::after { content: '.'; color: #44dce4 }
      p { font-size: 44px; line-height: 1.2; width: 560px; text-wrap: balance; margin: 0 }
      footer { display: flex; align-items: center; gap: 20px; font-size: 32px; color: #bbc9ca }
      footer img { border: 2px solid #3c494a; border-radius: 12px }
      body > img { object-fit: cover }
    </style>
    <main><section><h1></h1><p></p></section>
      <footer><img src="${logo}" width="68" height="68" alt="">${SITE_ALTERNATE_NAME}</footer>
    </main>
    <img src="${photo}" width="492" height="630" alt="Josh Tell in the mountains"></html>`);
  for (const preview of Object.values(SOCIAL_PREVIEWS)) {
    await page.evaluate(async ({ heading, summary }) => {
      document.querySelector('h1').textContent = heading;
      document.querySelector('p').textContent = summary;
      await document.fonts.ready;
    }, preview);
    await page.screenshot({ path: join(output, preview.file), quality: 91 });
  }
} finally {
  await browser.close();
}
