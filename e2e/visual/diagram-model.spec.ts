import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const example = (page: Page, id: string) => page.locator(`diagram-model-${id}-example`);

test.describe('diagram model', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/components/diagram-model');
    await page.locator('main h1').first().waitFor();
  });

  test('transactions commit, reject atomically and undo', async ({ page }) => {
    const root = example(page, 'transactions');
    await root.getByRole('button', { name: 'Move request', exact: true }).click();
    await expect(root.getByText('revision 1')).toBeVisible();
    await expect(root.getByText('"x": 40')).toBeVisible();
    await root.getByRole('button', { name: 'Remove request', exact: true }).click();
    await expect(root.getByText('rejected')).toBeVisible();
    await expect(root.getByText('/connectors/0/source/nodeId')).toBeVisible();
    await expect(root.getByText('revision 1')).toBeVisible();
    await root.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(root.getByText('revision 2')).toBeVisible();
    await expect(root.getByText('"x": 0').first()).toBeVisible();
    await expect(root.getByRole('button', { name: 'Redo', exact: true })).toBeEnabled();
  });

  test('short input is completed or explained', async ({ page }) => {
    const root = example(page, 'short-input');
    await expect(root.getByText('"name": "Layer 1"')).toBeVisible();
    await root.getByText('Two pages, no pageId').click();
    await expect(root.getByText('/nodes/0/pageId — The model has several pages: set pageId.')).toBeVisible();
  });

  test('the scene follows edits and picks what is under the probe', async ({ page }) => {
    const root = example(page, 'scene');
    const drawing = root.getByRole('group', { name: /Scene of three nodes/ });
    await expect(root.getByText('node: check')).toBeVisible();
    await drawing.scrollIntoViewIfNeeded();
    const box = await drawing.boundingBox();
    if (!box) {
      throw new Error('no drawing');
    }
    const scale = box.width / 620;
    await page.mouse.click(box.x + 90 * scale, box.y + 75 * scale);
    await expect(root.getByText('node: request')).toBeVisible();
    await drawing.focus();
    for (let step = 0; step < 11; step += 1) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(root.getByText('connector: to-check')).toBeVisible();
    const before = await root.locator('path.line').first().getAttribute('d');
    await root.getByText('Bézier').click();
    await expect.poll(() => root.locator('path.line').first().getAttribute('d')).not.toBe(before);
    await expect(root.locator('path.line').first()).toHaveAttribute('d', /C/);
    const diamond = await root.locator('polygon.shape').nth(1).getAttribute('points');
    await root.getByRole('button', { name: 'Rotate check', exact: true }).click();
    await expect.poll(() => root.locator('polygon.shape').nth(1).getAttribute('points')).not.toBe(diamond);
  });

  test('a controlled store waits for the host', async ({ page }) => {
    const root = example(page, 'controlled-store');
    await root.getByRole('button', { name: 'Propose a move', exact: true }).click();
    await expect(root.getByText('waiting: x 40')).toBeVisible();
    await expect(root.getByText('saved x 0')).toBeVisible();
    await root.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(root.getByText('saved x 40')).toBeVisible();
    await root.getByRole('button', { name: 'Propose a move', exact: true }).click();
    await root.getByRole('button', { name: 'Reject', exact: true }).click();
    await expect(root.getByText('saved x 40')).toBeVisible();
    await expect(root.getByText('Last answer: rejected.')).toBeVisible();
  });

  test('dirty state follows saves and loading checks the JSON', async ({ page }) => {
    const root = example(page, 'save-and-load');
    await expect(root.getByText('Saved', { exact: true })).toBeVisible();
    await root.getByRole('button', { name: 'Edit the note', exact: true }).click();
    await expect(root.getByText('Unsaved changes')).toBeVisible();
    await root.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(root.getByText('Saved', { exact: true })).toBeVisible();
    const json = root.getByRole('textbox', { name: 'Stored JSON' });
    await json.fill('{"nodes": []}');
    await root.getByRole('button', { name: 'Load', exact: true }).click();
    await expect(root.getByText('/schemaVersion — A saved document needs schemaVersion 1.')).toBeVisible();
    await json.fill('{"schemaVersion": 1, "nodes": []}');
    await root.getByRole('button', { name: 'Load', exact: true }).click();
    await expect(root.getByText('Loaded 0 node(s).')).toBeVisible();
  });

  test('binds rows and saves through a provider', async ({ page }) => {
    const binding = example(page, 'data-binding');
    await binding.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(binding.locator('.status')).toHaveText('3 rows · 3 nodes · last refresh committed');
    await binding.getByRole('button', { name: 'Add a person' }).click();
    await binding.getByRole('button', { name: 'Rename Ada' }).click();
    await expect(binding.locator('tx-diagram-node').first()).toContainText('Ada Lovelace');
    await expect(binding.locator('.status')).toHaveText('4 rows · 4 nodes · last refresh committed');

    const files = example(page, 'persistence-controller');
    await files.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await files.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(files.locator('.status')).toContainText('saved · everything saved', { timeout: 5000 });
    await files.getByText('Server fails', { exact: true }).click();
    const note = await files.locator('[data-node-id="draft"]').boundingBox();
    if (!note) {
      throw new Error('note');
    }
    await page.mouse.move(note.x + 50, note.y + 40);
    await page.mouse.down();
    await page.mouse.move(note.x + 150, note.y + 60, { steps: 5 });
    await page.mouse.up();
    await files.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(files.locator('.status')).toContainText('The server is down', { timeout: 5000 });
    await files.getByText('Server fails', { exact: true }).click();
    await files.getByRole('button', { name: 'Retry' }).click();
    await expect(files.locator('.status')).toContainText('everything saved', { timeout: 5000 });
  });
});
