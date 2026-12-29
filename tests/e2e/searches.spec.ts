import { expect, test } from '@playwright/test';
import { query, signUp } from './helpers';

const results = 'main ul h3';

test('a typo is corrected, and the page says so', async ({ page }) => {
  await page.goto('/opportunities');
  await page.getByRole('searchbox').fill('machine lerning');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('Nothing matches “machine lerning”. Showing results for machine learning instead.')).toBeVisible();
  await expect(page.locator(results, { hasText: 'Machine Learning Intern' })).toBeVisible();
});

test('says when only some words match, and how a word was read', async ({ page }) => {
  await page.goto('/opportunities?q=machine+learning+reykjavik');
  await expect(page.getByText(/These match some of them, closest first/)).toBeVisible();
  await page.goto('/opportunities?q=remote+intern');
  await expect(page.getByText('Read “remote” as remote only. Put a word in quotes to search for it exactly.')).toBeVisible();
});

test('a saved search shows what is new, once', async ({ page }) => {
  const email = await signUp(page);
  await page.goto('/opportunities?q=machine+learning');
  await page.getByRole('button', { name: 'Save this search' }).click();
  await expect(page.getByText(/Search saved. Discover shows/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search saved' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/saved');
  await expect(page.getByRole('region', { name: 'Saved searches' }).getByRole('link', { name: 'Search: machine learning' })).toBeVisible();
  await query(`update saved_searches set seen_at = now() - interval '30 days' where user_id = (select id from "user" where email = $1)`, [email]);
  await page.goto('/discover');
  const news = page.getByRole('region', { name: 'New in your saved searches' });
  await expect(news).toContainText(/\d+ new/);
  const seen = page.waitForResponse((r) => r.url().endsWith('/seen') && r.ok());
  await news.getByRole('link').click();
  await expect(page.getByText('New since you last looked').first()).toBeVisible();
  await seen;
  await page.goto('/discover');
  await expect(news).toHaveCount(0);

  await page.goto('/saved');
  await page.getByRole('button', { name: 'Remove saved search: Search: machine learning' }).click();
  await expect(page.getByRole('region', { name: 'Saved searches' })).toHaveCount(0);
});

test('a visitor who saves a search signs in and returns to it', async ({ page }) => {
  await page.goto('/opportunities?q=machine&region=india');
  await page.getByRole('button', { name: 'Save this search' }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fopportunities%3Fq%3Dmachine%26region%3Dindia$/);
});

test('moving a stage on the tracker keeps the confirmation and keyboard focus', async ({ page }) => {
  await signUp(page);
  await page.goto('/hackathons');
  await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
  await page.getByRole('button', { name: 'Track application' }).click();
  await expect(page).toHaveURL(/\/tracker\/.{36}/);
  await page.goto('/tracker');
  const stage = page.getByLabel('Stage for Fixture Hack 2027');
  await stage.selectOption('applied');
  await expect(page.getByRole('heading', { name: 'Applied', level: 2 })).toBeVisible();
  await expect(page.getByText('Moved to Applied.')).toBeVisible();
  await expect(stage).toBeFocused();
});

test('the old address of a merged listing leads to the one that was kept', async ({ page }) => {
  const row = (await query(`select id, slug from opportunities where title = 'Fixture Hack 2027'`))[0]!;
  await query(`insert into old_slugs (slug, opportunity_id) values ('fixture-old-address', $1) on conflict do nothing`, [row.id]);
  await page.goto('/opportunities/fixture-old-address');
  await expect(page).toHaveURL(new RegExp(`/opportunities/${row.slug}$`));
});
