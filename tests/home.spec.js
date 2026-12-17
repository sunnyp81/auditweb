import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const open = async (page) => {
  await page.addInitScript(() => localStorage.setItem('cookie-consent', 'rejected'));
  await page.goto('/');
};
const example = (page, name) => page.getByRole('group', { name: `Example HTML: ${name}` });

test('code examples are judged by the real checker as the visitor types', async ({ page }) => {
  const scripts = [];
  page.on('request', request => scripts.push(request.url()));
  await open(page);
  const robots = example(page, 'HTML indexing directives');
  await robots.scrollIntoViewIfNeeded();
  expect(scripts.some(url => url.includes('html-audit'))).toBe(false);
  const input = page.getByLabel('Robots directive');
  await input.fill('index');
  await expect(robots.locator('[data-status]')).toHaveText('Observed: no HTML noindex found');
  await expect(robots.locator('[data-advice]')).toContainText('doesn’t prove the page can be indexed');
  await input.fill('none');
  await expect(robots.locator('[data-status]')).toHaveText('Review: noindex directive present');
  const heading = example(page, 'Main heading');
  await page.getByLabel('Main heading text').fill('<b>"Hi"</b>');
  await expect(heading.locator('[data-status]')).toHaveText('Observed: main heading found');
  await expect(heading.locator('b')).toHaveCount(0);
  await expect(heading.locator('[data-advice]')).toContainText('There’s one H1 and it has text');
  await page.getByLabel('Main heading text').fill('');
  await expect(heading.locator('[data-status]')).toHaveText('Review: no text in the main heading');
  await expect(heading.locator('[data-advice]')).toContainText('it’s empty');
  const image = example(page, 'Image alt attributes');
  await expect(image.locator('.attr').first()).toBeHidden();
  await page.getByLabel('Image alt text').fill('Red bike');
  await expect(image.locator('[data-status]')).toHaveText('Observed: alt attribute found');
  await expect(image.locator('.attr').first()).toBeVisible();
  const canonical = example(page, 'Canonical URL');
  await page.getByLabel('Canonical address').fill('/red-bikes/');
  await expect(canonical.locator('[data-status]')).toHaveText('Observed: canonical matches the page being checked');
  for (const unusable of ['', 'ftp://a.com']) {
    await page.getByLabel('Canonical address').fill(unusable);
    await expect(canonical.locator('[data-status]')).toHaveText('Review: canonical isn’t a usable web address');
  }
  await page.getByLabel('Canonical address').fill('/old-bikes/');
  await expect(canonical.locator('[data-status]')).toHaveText('Review: canonical differs from the page being checked');
});

test('a cleared field stays big enough to type in, and typing wins over the fix', async ({ page }) => {
  await open(page);
  for (const input of await page.locator('input.slot').all()) {
    await input.fill('');
    expect((await input.boundingBox()).width).toBeGreaterThan(44);
  }
  const robots = example(page, 'HTML indexing directives');
  const input = page.getByLabel('Robots directive');
  await input.fill('noindex');
  await expect(robots.locator('[data-status]')).toHaveText('Review: noindex directive present');
  await robots.locator('[data-fix-it]').evaluate((button) => {
    button.click();
    const field = button.closest('[data-check]').querySelector('input');
    field.value = 'none';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(700);
  await expect(input).toHaveValue('none');
});

test('the examples say so when the checker cannot be loaded', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/html-audit*', route => route.abort());
  await open(page);
  await page.getByLabel('Robots directive').fill('index');
  await expect(example(page, 'HTML indexing directives').locator('[data-status]')).toHaveText('The checker didn’t load');
  expect(errors).toEqual([]);
});

test('the logo goes back to flat colour if the drawing is lost', async ({ page }) => {
  await open(page);
  await expect(page.locator('.mark .glass-on, .mark.glass-on, .glass-on').first()).toBeVisible({ timeout: 15000 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('.glass-canvas').first().evaluate(el => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await expect(page.locator('.mark .glass-canvas')).toHaveCount(0);
  await page.mouse.move(400, 300); await page.mouse.move(600, 320);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.waitForTimeout(400);
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
  test(`every example shows its fix and goes back without moving the page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      window.cls = 0;
      new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page);
    const heights = () => page.locator('.code').evaluateAll(all => all.map(el => Math.round(el.getBoundingClientRect().height)));
    const before = await heights();
    const buttons = page.locator('[data-fix-it]');
    await expect(buttons).toHaveCount(4);
    for (const block of await page.locator('.code').all()) {
      const button = block.locator('[data-fix-it]');
      await expect(button).toHaveText('Show the fix');
      await button.focus(); await page.keyboard.press('Enter');
      await expect(button).toHaveText('Put it back');
      await expect(block.locator('[data-status]')).toContainText('Observed:');
      expect(await block.locator('code').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    expect(await heights()).toEqual(before);
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
    for (const button of await buttons.all()) { await button.click(); await expect(button).toHaveText('Show the fix'); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => window.cls)).toBeLessThan(0.02);
  });
}

test('the logo stays readable when the browser has no WebGL', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page);
  await page.waitForTimeout(500);
  await expect(page.locator('.glass-on')).toHaveCount(0);
  await expect(page.locator('.glass-canvas')).toHaveCount(0);
  expect(await page.locator('.mark .web').evaluate(el => getComputedStyle(el).color)).toBe('rgb(34, 211, 238)');
  expect(errors).toEqual([]);
});

test('every part of the header and footer logo keeps its colour inside the letters', async ({ page }) => {
  await open(page);
  for (const part of await page.locator('header a[href="/"] span, footer a[href="/"], footer a[href="/"] span').all()) {
    expect(await part.evaluate(el => getComputedStyle(el).backgroundClip)).toBe('text');
  }
});

test('homepage loads its own font and leaves other pages on theirs', async ({ page }) => {
  const requested = [];
  page.on('request', request => requested.push(request.url()));
  await open(page);
  expect(requested.some(url => url.includes('fonts.googleapis.com'))).toBe(false);
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(1);
  await page.goto('/about/');
  await expect(page.locator('link[href*="fonts.googleapis.com/css2"]')).toHaveCount(1);
});
