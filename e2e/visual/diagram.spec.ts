import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const example = (page: Page, id: string) => page.locator(`diagram-${id}-example`);

test.describe('diagram canvas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/components/diagram');
    await page.locator('main h1').first().waitFor();
  });

  test('fits the flow into the canvas and draws markers and labels', async ({ page }) => {
    const root = example(page, 'basic');
    await root.scrollIntoViewIfNeeded();
    const canvas = await root.locator('tx-diagram-viewport').boundingBox();
    const review = await root.locator('[data-node-id="review"]').boundingBox();
    const ship = await root.locator('[data-node-id="ship"]').boundingBox();
    if (!canvas || !review || !ship) {
      throw new Error('missing boxes');
    }
    expect(review.x).toBeGreaterThan(canvas.x);
    expect(ship.x + ship.width).toBeLessThan(canvas.x + canvas.width);
    await expect(root.locator('[data-connector-id="yes"] .tx-diagram-connector-marker[data-paint="fill"]')).toHaveCount(1);
    await expect(root.locator('[data-label-id="yes-label"]')).toHaveText('Yes');
    await expect(root.locator('[data-node-id="decide"]')).toHaveAttribute('aria-label', 'Approved?');
  });

  test('hides a layer and collapses a container', async ({ page }) => {
    const root = example(page, 'layers-and-containers');
    await expect(root.locator('[data-node-id="note"]')).toHaveCount(1);
    await root.getByRole('button', { name: 'Hide notes layer', exact: true }).click();
    await expect(root.locator('[data-node-id="note"]')).toHaveCount(0);
    await expect(root.locator('[data-connector-id="note-publish"]')).toHaveCount(0);
    await root.getByRole('button', { name: 'Collapse team', exact: true }).click();
    await expect(root.locator('[data-node-id="draft"]')).toHaveCount(0);
    await expect(root.locator('[data-connector-id="draft-check"]')).toHaveCount(0);
    await expect(root.locator('[data-connector-id="check-publish"]')).toHaveCount(1);
    await root.getByRole('button', { name: 'Expand team', exact: true }).click();
    await expect(root.locator('[data-node-id="draft"]')).toHaveCount(1);
  });

  test('changes the connector paint order', async ({ page }) => {
    const root = example(page, 'edge-layer');
    const z = async (selector: string) => Number(await root.locator(selector).evaluate((element) => getComputedStyle(element).zIndex));
    expect(await z('[data-connector-id="through"]')).toBeLessThan(await z('[data-node-id="cover"]'));
    await root.getByText('Above', { exact: true }).click();
    await expect.poll(async () => (await z('[data-connector-id="through"]')) > (await z('[data-node-id="cover"]'))).toBe(true);
  });
});
