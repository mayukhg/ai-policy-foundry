import { test, expect } from '@playwright/test';
import { assertNoPageCrash, gotoApp, navigateTo } from './helpers';

test.describe('Overview', () => {
  test('opens on the Policy Generator and shows the card figures on Overview', async ({ page }) => {
    await gotoApp(page);
    await expect(page.getByRole('heading', { name: 'AI-Powered Policy Generator' })).toBeVisible();

    await navigateTo(page, 'Overview');
    await assertNoPageCrash(page);
    await expect(page.getByText('30 min', { exact: true })).toBeVisible();
    await expect(page.getByText('95%+', { exact: true })).toBeVisible();
    await expect(page.getByText('$2.4M', { exact: true })).toBeVisible();
    await expect(page.getByText(/1–3 weeks/).first()).toBeVisible();
    await expect(page.getByText(/Confidential|Executive Demo|70% time|94%|<24hrs/i)).toHaveCount(0);
  });
});
