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
});
