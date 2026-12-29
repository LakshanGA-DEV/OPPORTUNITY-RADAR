import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { makeAdmin, query, signUp } from './helpers';

const PUBLIC = ['/', '/discover', '/opportunities', '/internships', '/hackathons', '/ambassadors', '/research', '/builders', '/events', '/calendar', '/sources', '/privacy', '/sign-in', '/sign-up', '/opportunities?q=nothing-matches-this'];
const PRIVATE = ['/discover', '/saved', '/tracker', '/calendar', '/profile', '/submit', '/admin', '/admin/listings?view=all', '/admin/moderation', '/admin/duplicates', '/admin/sources', '/admin/categories', '/admin/logs'];

async function check(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' | ')}`), path).toEqual([]);
}
const listingPaths = async () => (await query<{ slug: string }>(`select slug from opportunities where title in ('Machine Learning Intern', 'Fixture Hack 2027', 'Fixture Old Fellowship')`)).map((r) => `/opportunities/${r.slug}`);

for (const theme of ['dark', 'light']) {
  test.describe(`${theme} theme`, () => {
    // Animations are checked at rest, the way a reader sees the page.
    test.use({ contextOptions: { reducedMotion: 'reduce' } });
    test.setTimeout(150_000);
    test.beforeEach(({ context, baseURL }) => context.addCookies([{ name: 'theme', value: theme, url: baseURL! }]));
    test('public pages have no detectable accessibility problems', async ({ page }) => { for (const p of [...PUBLIC, ...(await listingPaths())]) await check(page, p); });
    test('signed-in and admin pages have no detectable accessibility problems', async ({ page }) => {
      const email = await signUp(page);
      await makeAdmin(email);
      await page.goto('/hackathons');
      await page.getByRole('button', { name: /^Save: Fixture Hack/ }).click();
      await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
      await page.getByRole('button', { name: 'Track application' }).click();
      await expect(page).toHaveURL(/\/tracker\/.{36}/);
      const [{ id }] = await query<{ id: string }>(`select id from opportunities where title = 'Fixture Hack 2027'`) as [{ id: string }];
      // A saved search with something new shows on Saved and Discover.
      await query(`insert into saved_searches (user_id, query, seen_at) select id, 'q=machine', now() - interval '30 days' from "user" on conflict do nothing`);
      // A due next step puts the "needs your attention" panel on the tracker.
      await query(`update applications set next_action = 'Draft the idea', next_action_on = current_date`);
      for (const p of [new URL(page.url()).pathname, `/admin/listings/${id}`, ...PRIVATE, '/opportunities?region=india&mode=remote&eligible=1', '/opportunities?q=machine+lerning', '/opportunities?q=remote+intern']) await check(page, p);
    });
  });
}

test('no page scrolls sideways on phones or tablets', async ({ page }) => {
  test.setTimeout(120_000);
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of [...PUBLIC, ...(await listingPaths())]) {
      await page.goto(p);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${p} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('the whole search flow works from the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('hack');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/q=hack/);
  await expect(page.getByRole('heading', { name: 'Fixture Hack 2027' })).toBeVisible();
});

test('the radar is one tab stop, moves with arrow keys and opens with Enter', async ({ page }) => {
  await page.goto('/');
  const dots = page.getByRole('group', { name: /Radar/ }).getByRole('link');
  expect(await dots.count()).toBeGreaterThan(2);
  await expect(page.locator('.blip[tabindex="0"]')).toHaveCount(1);
  await dots.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(dots.nth(1)).toBeFocused();
  const href = await dots.nth(1).getAttribute('href');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('every radar dot is actually visible', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(3000);
  expect(await page.locator('.blip').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))).not.toContain('0');
});

test('the phone menu opens, reports its state and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tracker' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('the theme choice is remembered', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Theme').selectOption('light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('search and filters still work', async ({ page }) => {
    await page.goto('/opportunities');
    await page.getByRole('searchbox').fill('machine learning');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Machine Learning Intern' })).toBeVisible();
  });
});
