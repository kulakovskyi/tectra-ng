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

  test('selects by click, modifier click, rectangle and keyboard', async ({ page }) => {
    const root = example(page, 'selection');
    const canvas = root.locator('tx-diagram-viewport');
    await canvas.scrollIntoViewIfNeeded();
    const center = async (id: string) => {
      const box = await root.locator(`[data-node-id="${id}"]`).boundingBox();
      if (!box) {
        throw new Error(id);
      }
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const inbox = await center('inbox');
    await page.mouse.click(inbox.x, inbox.y);
    await expect(root.getByText('Selected: inbox · focus: inbox')).toBeVisible();
    await expect(root.locator('[data-node-id="inbox"]')).toHaveAttribute('data-selected', 'true');
    const fix = await center('fix');
    await page.keyboard.down('Shift');
    await page.mouse.click(fix.x, fix.y);
    await page.keyboard.up('Shift');
    await expect(root.getByText('Selected: inbox, fix · focus: fix')).toBeVisible();
    const area = await canvas.boundingBox();
    if (!area) {
      throw new Error('canvas');
    }
    await page.mouse.move(area.x + 6, area.y + 6);
    await page.mouse.down();
    await page.mouse.move(inbox.x + 80, inbox.y + 80, { steps: 4 });
    await expect(root.locator('.tx-diagram-marquee')).toBeVisible();
    await page.mouse.up();
    await expect(root.locator('.tx-diagram-marquee')).toHaveCount(0);
    await expect(root.getByText(/Selected: inbox, to-triage/)).toBeVisible();
    await canvas.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(root.getByText('Selected: triage · focus: triage')).toBeVisible();
    await expect(canvas.locator('.tx-diagram-status')).toHaveText('Triage. 1 item selected');
    await page.keyboard.press('ControlOrMeta+a');
    await expect(root.getByText('Selected: inbox, triage, fix, close, to-triage, to-fix, to-close · focus: triage')).toBeVisible();
    const empty = { x: area.x + area.width - 10, y: area.y + area.height - 10 };
    await page.mouse.click(empty.x, empty.y);
    await expect(root.getByText(/Selected: nothing/)).toBeVisible();
  });

  test('zooms with the wheel and buttons and pans with the pan tool', async ({ page }) => {
    const root = example(page, 'navigation');
    const canvas = root.locator('tx-diagram-viewport');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    if (!box) {
      throw new Error('canvas');
    }
    const zoomTag = root.locator('tx-tag');
    const before = await zoomTag.textContent();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
    await expect.poll(() => zoomTag.textContent()).not.toBe(before);
    await root.getByRole('button', { name: 'Fit', exact: true }).click();
    await expect(zoomTag).toHaveText(before ?? '');
    const home = root.locator('[data-node-id="home"]');
    const start = await home.boundingBox();
    await root.getByRole('button', { name: 'Pan tool', exact: true }).click();
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 70, { steps: 5 });
    await page.mouse.up();
    const moved = await home.boundingBox();
    expect(Math.round((moved?.x ?? 0) - (start?.x ?? 0))).toBe(80);
    await root.getByRole('button', { name: 'Show the far node', exact: true }).click();
    const far = await root.locator('[data-node-id="far"]').boundingBox();
    expect(far && far.x > box.x && far.x + far.width < box.x + box.width).toBe(true);
  });

  test('moves, resizes, draws, edits text and undoes', async ({ page }) => {
    const root = example(page, 'editing');
    const canvas = root.locator('tx-diagram-viewport');
    await canvas.scrollIntoViewIfNeeded();
    const plan = root.locator('[data-node-id="plan"]');
    const start = await plan.boundingBox();
    if (!start) {
      throw new Error('plan');
    }
    await page.mouse.move(start.x + 40, start.y + 30);
    await page.mouse.down();
    await page.mouse.move(start.x + 80, start.y + 90, { steps: 6 });
    await page.mouse.up();
    const moved = await plan.boundingBox();
    expect(Math.abs((moved?.y ?? 0) - start.y)).toBeGreaterThan(30);
    await expect(root.locator('.tx-diagram-handle')).toHaveCount(5);
    const handle = root.locator('.tx-diagram-handle[data-handle="se"]');
    const corner = await handle.boundingBox();
    const before = await plan.boundingBox();
    if (!corner || !before) {
      throw new Error('handle');
    }
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(corner.x + 60, corner.y + 30, { steps: 6 });
    await page.mouse.up();
    const resized = await plan.boundingBox();
    expect((resized?.width ?? 0) - before.width).toBeGreaterThan(30);
    await root.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect.poll(async () => Math.round((await plan.boundingBox())?.width ?? 0)).toBe(Math.round(before.width));
    await root.getByText('Rectangle', { exact: true }).click();
    const area = await canvas.boundingBox();
    if (!area) {
      throw new Error('canvas');
    }
    const count = await root.locator('tx-diagram-node').count();
    await page.mouse.move(area.x + area.width - 220, area.y + area.height - 120);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width - 80, area.y + area.height - 40, { steps: 5 });
    await page.mouse.up();
    await expect(root.locator('tx-diagram-node')).toHaveCount(count + 1);
    const editor = root.locator('.tx-diagram-text-editor');
    await expect(editor).toBeFocused();
    await page.keyboard.type('Ship it');
    await page.keyboard.press('Enter');
    await expect(root.locator('tx-diagram-node').last()).toContainText('Ship it');
    await page.keyboard.press('Escape');
    await root.locator('[data-node-id="check"]').dblclick();
    await expect(editor).toHaveValue('Worth it?');
    await page.keyboard.press('Escape');
    await expect(editor).toHaveCount(0);
  });

  test('read-only shows no handles', async ({ page }) => {
    const root = example(page, 'permissions');
    const canvas = root.locator('tx-diagram-viewport');
    await canvas.scrollIntoViewIfNeeded();
    const fixed = await root.locator('[data-node-id="fixed"]').boundingBox();
    if (!fixed) {
      throw new Error('fixed');
    }
    await page.mouse.click(fixed.x + 20, fixed.y + 20);
    await expect(root.locator('.tx-diagram-handle')).toHaveCount(4);
    await root.getByText('Read only', { exact: true }).click();
    await expect(root.locator('.tx-diagram-handle')).toHaveCount(0);
  });
});
