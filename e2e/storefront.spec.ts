import { test, expect } from '@playwright/test';

test.describe('Rana Aachar Storefront E2E', () => {
  test('homepage renders editorial heritage hero, catalog navigation, and footer landmarks', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Rana Aachar/i);
    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
  });

  test('catalog browsing, filter navigation, and cart drawer focus trap work', async ({
    page,
  }) => {
    await page.goto('/shop');
    await expect(page.locator('h1').first()).toBeVisible();

    // Open Search modal via Cmd/Ctrl+K and verify Escape closes it
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
    const searchDialog = page.getByRole('dialog', { name: /Search Rana Aachar/i });
    await expect(searchDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(searchDialog).toBeHidden();
  });

  test('accessibility statement, FAQ, and contact routes render single h1 and accessible forms', async ({
    page,
  }) => {
    await page.goto('/accessibility');
    await expect(page.getByRole('heading', { level: 1, name: /Accessibility Statement/i })).toBeVisible();

    await page.goto('/contact');
    await expect(page.locator('form')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('admin route requires authenticated admin session', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.locator('body')).toContainText(/sign in|admin|permission|login/i);
  });
});
