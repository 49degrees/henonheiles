import { expect, test } from '@playwright/test';

test('the motion control is labeled, self-explanatory, and reversible', async ({ page }) => {
  await page.goto('/');
  const control = page.getByRole('button', { name: 'MOTION ON' });
  await expect(control).toBeVisible();
  await expect(control).toHaveAttribute('aria-pressed', 'true');
  await expect(control).toHaveAttribute('title', /Turn off optional reveal effects/);
  await expect(page.locator('#motion-status')).toBeHidden();

  await control.click();
  await expect(page.getByRole('button', { name: 'MOTION OFF' })).toHaveAttribute('aria-pressed', 'false');
  const notice = page.locator('#motion-status');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText('MOTION PAUSED · STATIC READING');
  await expect(notice).toHaveRole('status');
  await expect(page.locator('body')).not.toHaveClass(/motion-enabled/);
  await expect(page.locator('[data-reveal]').first()).toHaveClass(/is-visible/);

  const pausedControl = page.getByRole('button', { name: 'MOTION OFF' });
  await pausedControl.click();
  const resumed = page.getByRole('button', { name: 'MOTION ON' });
  await expect(resumed).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#motion-status')).toBeHidden();
  await expect(page.locator('body')).toHaveClass(/motion-enabled/);

  await resumed.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'MOTION OFF' })).toBeFocused();
});

test('system reduced motion produces a static reading state and cannot be overridden accidentally', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const control = page.getByRole('button', { name: 'MOTION OFF' });
  await expect(control).toBeDisabled();
  await expect(control).toHaveAttribute('aria-pressed', 'false');
  await expect(control).toHaveAttribute('title', /system requests reduced motion/);
  await expect(page.locator('#motion-status')).toHaveText('MOTION PAUSED · STATIC READING');
  await expect(page.locator('[data-reveal]').first()).toHaveCSS('opacity', '1');
});

test('the motion control and paused notice stay within phone, tablet, and desktop layouts', async ({ page }) => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const control = page.getByRole('button', { name: /^MOTION/ });
    const box = await control.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    const header = await page.locator('.site-header').boundingBox();
    await control.click();
    const notice = await page.locator('#motion-status').boundingBox();
    expect(notice).not.toBeNull();
    expect(header).not.toBeNull();
    expect(notice.x).toBeGreaterThanOrEqual(0);
    expect(notice.x + notice.width).toBeLessThanOrEqual(width);
    expect(notice.y).toBeGreaterThan(header.y + header.height - 1);
  }
});
