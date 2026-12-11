import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { thresholdValues } from '../src/geometry.js';

test('lab controls update exact geometry, attainability, and normalization', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1/12', exact: true }).click();
  await expect(page.getByTestId('r-minus')).toHaveText('0.5000');
  await expect(page.getByTestId('r-plus')).toHaveText('0.3660');
  await expect(page.getByTestId('d-value')).toHaveText('0.5000');
  await expect(page.getByTestId('steep-value')).toHaveText('0.1962');
  await expect(page.getByTestId('attainability')).toHaveText('Geometrically unattainable');

  await page.getByRole('spinbutton', { name: 'Fixed threshold numeric value' }).fill('0.5');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('beta-effective')).toHaveText('1.0000');
  await expect(page.getByTestId('attainability')).toHaveText('Geometrically attainable');

  await page.getByRole('button', { name: '9/64', exact: true }).click();
  await expect(page.getByTestId('d-value')).toHaveText('1.0000');
  await page.getByRole('spinbutton', { name: 'Fixed threshold numeric value' }).fill('0.1');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('onset-energy')).toHaveText('0.008452');

  await page.getByRole('tab', { name: 'Compare normalization' }).click();
  await page.getByRole('spinbutton', { name: 'Normalized fraction numeric value' }).fill('0.75');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Near escape', exact: true }).click();
  const expected = thresholdValues(0.165, 0.1, 0.75);
  const checks = {
    'r-minus': expected.rMinus.toFixed(4),
    'r-plus': expected.rPlus.toFixed(4),
    'd-value': expected.D.toFixed(4),
    'max-value': expected.maxAbs.toFixed(6),
    'steep-value': expected.steepRatio.toFixed(4),
    'beta-effective': expected.betaEffective.toFixed(4),
    'onset-energy': expected.onsetEnergy.toFixed(6),
    'adaptive-alpha': expected.adaptiveAlpha.toFixed(4),
  };
  for (const [id, value] of Object.entries(checks)) await expect(page.getByTestId(id)).toHaveText(value);
  await expect(page.locator('.adaptive-fraction')).toHaveText('Normalized: 75% at every energy.');
  await expect(page.locator('#adaptive-marker')).toBeVisible();

  await page.getByRole('button', { name: /Reset/ }).click();
  await expect(page.getByTestId('d-value')).toHaveText('0.6078');
  await expect(page.getByTestId('adaptive-alpha')).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Fixed threshold' })).toHaveAttribute('aria-selected', 'true');
});

test('numeric editing, keyboard sliders, and comparison tabs work', async ({ page }) => {
  await page.goto('/');
  const energy = page.getByRole('spinbutton', { name: 'Energy numeric value' });
  await energy.fill('');
  await energy.pressSequentially('0.05');
  await energy.press('Enter');
  await expect(page.getByTestId('d-value')).toHaveText('0.3196');

  const slider = page.getByRole('slider', { name: /^Energy/ });
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('0.050001');

  await page.getByRole('tab', { name: 'Fixed threshold', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Compare normalization' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Compare normalization' })).toHaveAttribute('aria-selected', 'true');

  const beta = page.getByRole('slider', { name: /^Normalized fraction/ });
  await beta.focus();
  await beta.press('ArrowRight');
  await expect(beta).toHaveValue('0.51');
  await energy.fill('1');
  await energy.press('Enter');
  await expect(energy).toHaveValue('0.1665');
  await expect(page.getByRole('slider', { name: /^Energy/ })).toHaveAttribute('aria-valuetext', /maximum allowed is 0.1665/);
});

test('equality at beta equals one is represented by extrema points, not a shaded area', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '9/64', exact: true }).click();
  await expect(page.getByTestId('attainability')).toHaveText('Geometrically attainable');
  await expect(page.getByTestId('fixed-extremum')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Compare normalization' }).click();
  await page.getByRole('spinbutton', { name: 'Normalized fraction numeric value' }).fill('1');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('adaptive-extremum')).toHaveCount(3);
  await expect(page.locator('.attainability-result')).toContainText('marked with circles rather than shaded area');
  await page.getByRole('button', { name: '0.05', exact: true }).click();
  await expect(page.getByTestId('fixed-extremum')).toHaveCount(0);
  await expect(page.getByTestId('adaptive-extremum')).toHaveCount(3);
});

test('analytic SVG cursor tracks energy changes and reverses exactly', async ({ page }) => {
  await page.goto('/');
  const curve = page.locator('#geometry-chart-curve');
  const initialCurve = await curve.getAttribute('d');
  await page.getByRole('button', { name: '0.05', exact: true }).click();
  const initialX = await page.locator('#geometry-chart-point').getAttribute('cx');
  await page.getByRole('button', { name: 'Near escape', exact: true }).click();
  const laterX = await page.locator('#geometry-chart-point').getAttribute('cx');
  expect(laterX).not.toBe(initialX);
  await expect(curve).toHaveAttribute('d', initialCurve);
  await page.getByRole('button', { name: '0.05', exact: true }).click();
  await expect(page.locator('#geometry-chart-point')).toHaveAttribute('cx', initialX);
  await expect(page.locator('#hero-contour-mid')).toHaveAttribute('d', /^M/);
  await expect(page.locator('#lab-well-boundary')).toHaveAttribute('d', /^M/);
});

test('the complete paper renders math, navigates its contents, and closes with Escape', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Full paper', exact: true });
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#paper-content h1')).toHaveText('Geometric Thresholds in the Hénon–Heiles System');
  await expect(page.getByRole('dialog').locator('.katex-error')).toHaveCount(0);
  await expect(page.locator('#paper-toc-list a')).toHaveCount(11);

  const normalForm = page.getByRole('link', { name: '6. Quartic normal form (context)' });
  await normalForm.click();
  await expect(page.locator('#paper-content h2').filter({ hasText: '6. Quartic normal form (context)' })).toBeInViewport();
  await page.getByRole('link', { name: 'Appendix A: Verification code and logged output' }).click();
  await expect(page.locator('#paper-content h2').filter({ hasText: 'Appendix A: Verification code and logged output' })).toBeInViewport();
  await expect(page.locator('#paper-content pre').last()).toContainText('E_alpha=0.008452');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(errors).toEqual([]);
});

test('publication links resolve and source files remain directly available', async ({ page, request }) => {
  await page.goto('/');
  const broken = await page.locator('a[href^="#"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')).filter((href) => !href || !document.getElementById(href.slice(1))));
  expect(broken).toEqual([]);
  const source = await request.get('/research-paper.md');
  expect(await source.text()).toBe(readFileSync('research-paper.md', 'utf8'));
  const script = await request.get('/downloads/appendix_a.py');
  expect(await script.text()).toContain('def verify_normal_form():');
  const figure = await request.get('/downloads/figure1.svg');
  expect(figure.headers()['content-type']).toContain('image/svg+xml');
  const log = await request.get('/downloads/original-output.txt');
  expect(await log.text()).toContain('r_alpha=0.1364, E_alpha=0.008452');
});

test('mobile navigation, compare controls, and the full-paper reader fit phone screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /Research lab/ }).click();
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('tab', { name: 'Compare normalization' }).click();
  await expect(page.getByRole('spinbutton', { name: 'Normalized fraction numeric value' })).toBeVisible();
  await page.getByRole('button', { name: 'Full paper', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => page.locator('#paper-content h1').count()).toBe(1);
  const reader = await page.locator('.paper-content').evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(reader).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
});

test('a no-JavaScript visit keeps styles and a direct paper route available', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 844 }, javaScriptEnabled: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Geometric.*Thresholds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read the complete research paper' })).toHaveAttribute('href', '/research-paper.md');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(page.locator('#energy-range')).toBeDisabled();
  await page.close();
});

test('short desktop viewports keep the hero actions above the folio', async ({ page }) => {
  for (const [width, height] of [[1440, 800], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const action = await page.locator('.hero-actions').boundingBox();
    const folio = await page.locator('.hero-footer').boundingBox();
    expect(action).not.toBeNull();
    expect(folio).not.toBeNull();
    expect(action.y + action.height).toBeLessThan(folio.y - 16);
  }
});
