import { expect, test } from '@playwright/test';

test('editorial text remains selectable and native copy events are not blocked', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.body).userSelect)).not.toBe('none');
  const heading = page.locator('h1').first();
  expect(await heading.evaluate((node) => getComputedStyle(node).userSelect)).not.toBe('none');
  const selectionText = await heading.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return selection?.toString() ?? '';
  });
  expect(selectionText).toContain('Geometric');

  const defaults = await page.evaluate(() => {
    const outcomes = {};
    const target = document.querySelector('h1');
    if (!target) throw new Error('The paper heading is missing.');
    for (const type of ['copy', 'cut', 'paste', 'contextmenu']) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      outcomes[type] = event.defaultPrevented;
    }
    const key = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(key);
    outcomes['ctrl+c'] = key.defaultPrevented;
    return outcomes;
  });
  expect(defaults).toEqual({ copy: false, cut: false, paste: false, contextmenu: false, 'ctrl+c': false });
  expect(await page.evaluate(() => window.getSelection()?.toString() || '')).toContain('Geometric');

  await page.getByRole('button', { name: 'Full paper', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#paper-content p').first()).toBeVisible();
  expect(await page.locator('#paper-content').evaluate((node) => getComputedStyle(node).userSelect)).not.toBe('none');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the closing statement credits Jasper Liu without hiding the full paper route', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('by-jasper-liu')).toContainText('Jasper Liu');
  await expect(page.locator('.site-footer')).toContainText('Jasper Liu');
  await expect(page.locator('.site-footer a[href="/research-paper.md"]')).toBeVisible();
  await expect(page.locator('#closing-title')).toContainText(/Instability is not\s*transport\./);
});

test('the paper reader deep link opens and closing restores a clean page URL', async ({ page }) => {
  await page.goto('/#paper');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#paper-content h1')).toHaveText('Geometric Thresholds in the Hénon–Heiles System');
  await expect(page).toHaveURL(/#paper$/);
  await page.getByRole('button', { name: 'Close full paper' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/#paper$/);
});

test('the complete Markdown reader supports direct in-dialog contents navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open full paper' }).click();
  const appendix = page.getByRole('link', { name: 'Appendix A: Verification code and logged output' });
  await appendix.click();
  const heading = page.locator('#paper-content h2').filter({ hasText: 'Appendix A: Verification code and logged output' });
  await expect(heading).toBeInViewport();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#paper-content pre').last()).toContainText('E_alpha=0.008452');
});
