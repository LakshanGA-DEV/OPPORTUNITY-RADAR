import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { query, signUp } from './helpers';

test('a student finds, saves, tracks and schedules an opportunity', async ({ page }) => {
  await test.step('visit the homepage', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('group', { name: /Radar of upcoming deadlines/ }).getByRole('link').first()).toBeVisible();
  });
  await signUp(page);
  await test.step('fill in a profile', async () => {
    await page.getByLabel('Level').selectOption('bachelors');
    await page.getByLabel('Course length in years').fill('4');
    await page.getByLabel('Year you will graduate').fill('2029');
    await page.getByLabel('Skills', { exact: true }).fill('Python, Machine learning');
    await page.getByRole('checkbox', { name: 'AI and machine learning' }).check();
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Year you will graduate')).toHaveValue('2029');
  });
  await test.step('browse, search for an AI/ML internship and filter for India', async () => {
    await page.getByRole('link', { name: 'All opportunities' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'All opportunities' })).toBeVisible();
    await page.getByRole('searchbox').fill('AI/ML internship');
    await page.getByRole('radio', { name: 'In India', exact: true }).check();
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/region=india/);
    await expect(page.getByRole('heading', { name: 'Machine Learning Intern' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Software Engineering Intern' })).toHaveCount(0);
    await expect(page.getByText(/Recommended because it matches your interest in AI and machine learning/)).toBeVisible();
  });
  await test.step('open it and inspect the source', async () => {
    await page.getByRole('link', { name: 'Machine Learning Intern' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Machine Learning Intern' })).toBeVisible();
    await expect(page.getByText('Deadline not confirmed').first()).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    const source = page.getByRole('region', { name: 'Where this came from' });
    await expect(source.getByRole('link', { name: /Fixture Labs careers/ })).toHaveAttribute('href', /greenhouse\.io/);
    const apply = page.getByRole('link', { name: /^Apply/ });
    await expect(apply).toHaveAttribute('href', 'https://job-boards.greenhouse.io/fixturelabs/jobs/101?gh_src=abc');
    await expect(apply).toHaveAttribute('rel', /noopener/);
  });
  await test.step('save it', async () => {
    await page.getByRole('button', { name: /^Save: Machine/ }).click();
    await expect(page.getByRole('button', { name: /^Remove from saved/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Saved' }).click();
    await expect(page.getByRole('heading', { name: 'Machine Learning Intern' })).toBeVisible();
  });
  await test.step('track an opportunity that has a deadline', async () => {
    await page.goto('/hackathons');
    await page.getByRole('link', { name: 'Fixture Hack 2027' }).click();
    await expect(page.getByText('Eligibility confirmed')).toBeVisible();
    await expect(page.getByRole('timer')).toBeVisible();
    await page.getByRole('button', { name: 'Track application' }).click();
    await expect(page).toHaveURL(/\/tracker\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('checkbox', { name: 'Idea summary' })).toBeVisible();
  });
  await test.step('update its status, notes and checklist', async () => {
    await page.getByLabel('Application stage').selectOption('preparing');
    await expect(page.getByText('Moved to Preparing', { exact: true })).toBeVisible();
    await page.getByLabel('Next step').fill('Draft the idea');
    await page.getByLabel('Notes').fill('Ask Ravi to join');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Changes saved.')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Idea summary' }).check();
    await page.getByLabel('Add a document').fill('College ID');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'College ID' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Idea summary' })).toBeChecked();
    await expect(page.getByLabel('Notes')).toHaveValue('Ask Ravi to join');
  });
  await test.step('add a reminder, then see it when it is due', async () => {
    await page.getByRole('checkbox', { name: /^3 days before/ }).check();
    await page.getByRole('button', { name: 'Save reminders' }).click();
    await expect(page.getByText(/1 reminder set/)).toBeVisible();
    await page.goto('/calendar');
    await expect(page.getByRole('region', { name: 'Reminders you have set' }).getByRole('link', { name: 'Fixture Hack 2027' })).toBeVisible();
    await query(`update notifications set scheduled_at = now() - interval '1 minute'`);
    await page.goto('/discover');
    await expect(page.getByRole('region', { name: 'Reminders' })).toContainText('Fixture Hack 2027');
    await page.getByRole('button', { name: /^Dismiss reminder/ }).click();
    await expect(page.getByRole('region', { name: 'Reminders' })).toHaveCount(0);
  });
  await test.step('export to a calendar', async () => {
    await page.goto('/calendar');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Export as .ics' }).click()]);
    const text = await readFile(await download.path(), 'utf8');
    expect(download.suggestedFilename()).toBe('opportunity-radar.ics');
    expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(text).toContain('SUMMARY:Deadline: Fixture Hack 2027');
    expect(text).toMatch(/DTSTART:\d{8}T182900Z/);
  });
});

test('says plainly when a known requirement rules someone out', async ({ page }) => {
  await signUp(page, 'Ben');
  await page.getByLabel('Level').selectOption('bachelors');
  await page.getByLabel('Course length in years').fill('4');
  await page.getByLabel('Year you will graduate').fill('2029');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  await page.goto('/research');
  await page.getByRole('link', { name: 'Fixture Summer Research' }).click();
  await expect(page.getByText('Not eligible based on known criteria')).toBeVisible();
  await expect(page.getByText('You will have completed 2.')).toBeVisible();
  await expect(page.getByText('The organizer published a date but no closing time')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('expired listings say so and offer no way to apply', async ({ page }) => {
  await page.goto('/research?past=1');
  await page.getByRole('link', { name: 'Fixture Old Fellowship' }).click();
  await expect(page.getByText('This has expired.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^(Apply|Register)/ })).toHaveCount(0);
});

test('a suggestion goes from a student to a moderator to the public', async ({ page, browser }) => {
  await signUp(page);
  await page.goto('/submit');
  await page.getByLabel('Name of the opportunity').fill('Fixture Student Summit');
  await page.getByLabel('Who runs it').fill('Fixture Society');
  await page.getByLabel('Type').selectOption('event');
  await page.getByLabel('Official page').fill('https://summit.fixture.example/');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { name: 'Sent for review' })).toBeVisible();
  await page.goto('/opportunities?q=Student+Summit');
  await expect(page.getByRole('heading', { name: 'Nothing matches those filters' })).toBeVisible();

  const other = await browser.newContext();
  const admin = await other.newPage();
  const email = await signUp(admin, 'Moderator');
  await query(`update "user" set role = 'admin' where email = $1`, [email]);
  await admin.goto('/admin/moderation');
  await admin.getByRole('button', { name: 'Approve: Fixture Student Summit' }).click();
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByRole('heading', { name: 'Fixture Student Summit' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Fixture Student Summit' })).toBeVisible();
  await expect(page.getByText('Community submitted').first()).toBeVisible();

  await admin.goto('/admin/listings?view=review');
  await admin.getByRole('button', { name: 'Mark verified: Fixture Student Summit' }).click();
  await admin.getByRole('button', { name: 'Mark verified' }).first().click();
  await expect(admin.getByRole('link', { name: 'Fixture Student Summit' })).toHaveCount(0);
  await admin.goto('/admin/logs');
  await expect(admin.getByRole('cell', { name: 'listing.verify' }).first()).toBeVisible();
  await other.close();
});

test('an account can be deleted with everything in it', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByLabel('Enter your password to confirm').fill('wrong password');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByText('That password is not correct.')).toBeVisible();
  await page.getByLabel('Enter your password to confirm').fill('correct horse battery');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  expect(await query(`select 1 from "user" where email = $1`, [email])).toHaveLength(0);
});
