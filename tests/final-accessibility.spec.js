import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('SVG figures, controls, and the complete reader remain accessible at desktop and phone widths', async ({ page }) => {
  test.setTimeout(90_000);
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    const paper = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(paper.violations, `${width}x${height} main paper`).toEqual([]);

    await page.getByRole('tab', { name: 'Compare normalization' }).click();
    await page.getByRole('button', { name: 'Near escape', exact: true }).click();
    const comparison = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(comparison.violations, `${width}x${height} comparison`).toEqual([]);

    await page.getByRole('button', { name: 'Full paper', exact: true }).click();
    await expect(page.locator('#paper-content h1')).toBeVisible();
    const reader = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(reader.violations, `${width}x${height} paper reader`).toEqual([]);
    await page.keyboard.press('Escape');
  }
});
