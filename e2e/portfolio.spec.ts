import { expect, test } from '@playwright/test';

test('keyboard navigation opens Projects and marks the active link', async ({ page, isMobile }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const toggle = nav.getByRole('button');
  const projects = nav.getByRole('link', { name: 'Projects' });

  if (isMobile) {
    await expect(projects).toBeHidden();
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(projects).toBeHidden();
    await toggle.tap();
  } else {
    await expect(toggle).toBeHidden();
  }
  await projects.press('Enter');
  await expect(page).toHaveURL('/projects');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Selected work.');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://joshtell.dev/social/projects.jpg');
  if (isMobile) {
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.tap();
  }
  await expect(projects).toHaveAttribute('aria-current', 'page');
});

test('earlier experience can be expanded from the keyboard', async ({ page }) => {
  await page.goto('/experience');
  const entry = page.locator('details').filter({ hasText: 'University of Otago' });
  const link = entry.getByRole('link', { name: 'Visit University of Otago' });
  await expect(link).toBeHidden();
  await entry.locator('summary').press('Enter');
  await expect(link).toBeVisible();
});

test('contact drafts survive rate limiting and clear after a successful retry', async ({ page }) => {
  const draft = { name: 'Test Visitor', email: 'visitor@example.com', message: 'A project enquiry' };
  const submissions: unknown[] = [];
  await page.route('**/api/contact', route => {
    submissions.push(route.request().postDataJSON());
    return submissions.length === 1
      ? route.fulfill({ status: 429, json: { error: 'Too many enquiries.' } })
      : route.fulfill({ json: { ok: true } });
  });
  await page.goto('/contact');
  const submit = page.getByRole('button', { name: 'Send message' });
  const message = page.getByRole('textbox', { name: 'Message' });
  await submit.click();
  await expect(page.getByText('Please add your name.')).toBeVisible();
  expect(submissions).toHaveLength(0);
  await page.getByRole('textbox', { name: 'Name' }).fill(draft.name);
  await page.getByRole('textbox', { name: 'Email' }).fill(draft.email);
  await message.fill(draft.message);
  await submit.click();
  await expect(page.getByText(/Too many messages/)).toBeVisible();
  await page.reload();
  await expect(message).toHaveValue(draft.message);
  await submit.click();
  await expect(page.getByText(/your message has been sent/)).toBeVisible();
  expect(submissions).toEqual([expect.objectContaining(draft), expect.objectContaining(draft)]);
  await page.reload();
  await expect(message).toHaveValue('');
});

test('missing pages return HTTP 404 and link back home', async ({ page }) => {
  const response = await page.goto('/missing-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found.');
  await page.getByRole('link', { name: 'Back to home' }).click();
  await expect(page).toHaveURL('/');
});

test.describe('prerendered pages', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of ['/', '/experience', '/projects', '/contact']) {
    test(`${path} has a share image and loads only relevant assets`, async ({ page }) => {
      const requests: URL[] = [];
      page.on('request', request => requests.push(new URL(request.url())));
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      const imagePath = `/social/${path === '/' ? 'home' : path.slice(1)}.jpg`;
      for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
        await expect(page.locator(tag)).toHaveAttribute('content', 'https://joshtell.dev' + imagePath);
      }
      const image = await page.request.get(imagePath);
      expect(image.headers()['content-type']).toBe('image/jpeg');
      expect(requests.filter(url => url.pathname.includes('/new-profile-'))).toHaveLength(path === '/' ? 1 : 0);
      const fonts = requests.filter(url => url.pathname.endsWith('.woff2'));
      expect(fonts.length).toBeGreaterThanOrEqual(2);
      expect(fonts.every(url => url.origin === new URL(page.url()).origin)).toBe(true);
    });
  }
});
