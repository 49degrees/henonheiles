import { expect, test } from '@playwright/test';
import { geometricValues, thresholdValues } from '../src/geometry.js';

test('optional reveal motion never replaces native scrolling or hides reading content', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('.hero');
  await expect(hero).toHaveCSS('position', 'relative');
  await page.getByRole('button', { name: 'MOTION ON' }).click();
  for (const element of await page.locator('[data-reveal]').all()) {
    await expect(element).toHaveCSS('opacity', '1');
  }
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 260);
  await page.waitForTimeout(120);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
});

test('the scroll-scrubbed story expands the exact well and advances through four beats', async ({ page }) => {
  await page.goto('/');
  const scene = await page.locator('[data-scroll-scene="argument"]').evaluate((element) => ({
    top: element.getBoundingClientRect().top + window.scrollY,
    height: element.getBoundingClientRect().height,
  }));
  const scrollToProgress = (progress) => page.evaluate(({ top, height, progress: value }) => {
    window.scrollTo(0, top - window.innerHeight * 0.4 + height * value);
  }, { ...scene, progress });

  await scrollToProgress(0.12);
  await page.waitForTimeout(60);
  const earlyEnergy = Number(await page.locator('#journey-energy').textContent());
  const earlyBoundary = await page.locator('#journey-boundary').getAttribute('d');
  await expect(page.locator('[data-scroll-beat="0"]')).toHaveClass(/is-active/);

  await scrollToProgress(0.86);
  await page.waitForTimeout(60);
  const lateEnergy = Number(await page.locator('#journey-energy').textContent());
  expect(lateEnergy).toBeGreaterThan(earlyEnergy + 0.07);
  expect(await page.locator('#journey-boundary').getAttribute('d')).not.toBe(earlyBoundary);
  await expect(page.locator('[data-scroll-beat="3"]')).toHaveClass(/is-active/);
  await expect(page.locator('#journey-threshold-mode')).toHaveText('NORMALIZED β = 0.5');
  expect(Number(await page.locator('#journey-bound').textContent())).toBeCloseTo(geometricValues(lateEnergy).D, 2);
});

test('the geometric proof curve draws with scroll and motion off restores a static page', async ({ page }) => {
  await page.goto('/');
  const section = await page.locator('#geometry').evaluate((element) => ({
    top: element.getBoundingClientRect().top + window.scrollY,
    height: element.getBoundingClientRect().height,
  }));
  await page.evaluate(({ top, height }) => {
    const progress = 0.62;
    window.scrollTo(0, top + progress * (height + window.innerHeight) - window.innerHeight);
  }, section);
  await page.waitForTimeout(60);
  expect(Number(await page.locator('#geometry-chart-curve').evaluate((element) => element.style.strokeDashoffset))).toBeLessThan(0.5);
  await expect(page.locator('#geometry-scroll-readout')).toContainText('SCROLL ENERGY E =');

  await page.getByRole('button', { name: 'MOTION ON' }).click();
  await expect(page.locator('.journey-visual')).toHaveCSS('position', 'static');
  expect(await page.locator('#geometry-chart-curve').evaluate((element) => element.style.strokeDashoffset)).toBe('');
  expect(await page.locator('#journey-energy').textContent()).toBe('0.0500');
});

test('the fixed-threshold chart and live verdict remain linked to exact geometry', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('spinbutton', { name: 'Fixed threshold numeric value' }).fill('1');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '0.05', exact: true }).click();
  const firstMarker = await page.locator('#calibration-point').getAttribute('cx');
  const firstY = await page.locator('#threshold-line').getAttribute('y1');
  const firstEnergy = Number(await page.locator('#energy-range').inputValue());
  expect(await page.getByTestId('attainability').textContent()).toBe('Geometrically unattainable');
  expect(await page.getByTestId('beta-effective').textContent()).toBe(thresholdValues(firstEnergy, 1).betaEffective.toFixed(4));

  await page.getByRole('button', { name: 'Near escape', exact: true }).click();
  await expect(page.locator('#calibration-point')).not.toHaveAttribute('cx', firstMarker);
  await expect(page.locator('#threshold-line')).toHaveAttribute('y1', firstY);
  await expect(page.getByTestId('attainability')).toHaveText('Geometrically attainable');
});

test('reduced motion presents a static paper while leaving SVG controls operational', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('[data-reveal]').first()).toHaveCSS('opacity', '1');
  await expect(page.locator('.hero-figure')).toHaveCSS('position', 'relative');
  const initial = await page.locator('#hero-contour-mid').getAttribute('d');
  await page.getByRole('button', { name: 'Near escape', exact: true }).click();
  await expect(page.locator('#geometry-chart-point')).not.toHaveAttribute('cx', '0');
  await expect(page.locator('#hero-contour-mid')).toHaveAttribute('d', initial);
  await expect(page.getByRole('button', { name: 'MOTION OFF' })).toBeDisabled();
});

test('phone and tablet layouts retain all controls without horizontal page overflow', async ({ page }) => {
  for (const [width, height] of [[320, 568], [320, 700], [390, 844], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole('slider', { name: /^Energy/ })).toBeVisible();
    await expect(page.locator('#hero-svg')).toBeVisible();
  }
});
