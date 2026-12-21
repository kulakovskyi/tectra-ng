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
    await page.mouse.move(start.x + 80, start.y + 70, { steps: 6 });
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
    await page.mouse.move(area.x + 40, area.y + area.height - 90);
    await page.mouse.down();
    await page.mouse.move(area.x + 180, area.y + area.height - 20, { steps: 5 });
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

  test('connects ports, edits a connector and waits for the host', async ({ page }) => {
    const root = example(page, 'connecting');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const invoice = await root.locator('[data-node-id="invoice"]').boundingBox();
    const ship = await root.locator('[data-node-id="ship"]').boundingBox();
    if (!invoice || !ship) {
      throw new Error('nodes');
    }
    const connectors = root.locator('tx-diagram-connector[data-connector-id]');
    await expect(connectors).toHaveCount(1);
    await page.mouse.move(invoice.x + 60, invoice.y + 30);
    await page.mouse.move(invoice.x + invoice.width - 1, invoice.y + invoice.height / 2);
    await page.mouse.down();
    await page.mouse.move(ship.x + 20, ship.y + 20, { steps: 8 });
    await expect(root.locator('.tx-diagram-connector--preview')).toHaveAttribute('data-valid', 'true');
    await page.mouse.up();
    await expect(connectors).toHaveCount(2);
    await expect(root.locator('.status')).toContainText('2 connectors · committed');
    await expect(root.locator('.tx-diagram-connector-handle[data-handle="segment"]')).toHaveCount(1);
    await root.getByRole('button', { name: 'Undo' }).click();
    await expect(connectors).toHaveCount(1);
    await root.getByText('Connect', { exact: true }).click();
    const order = await root.locator('[data-node-id="order"]').boundingBox();
    if (!order) {
      throw new Error('order');
    }
    await page.mouse.click(order.x + 40, order.y + 30);
    await page.mouse.move(ship.x + 50, ship.y + 30, { steps: 5 });
    await page.mouse.click(ship.x + 50, ship.y + 30);
    await expect(connectors).toHaveCount(2);

    const editing = example(page, 'editing-connectors');
    await editing.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const point = await editing.locator('[data-connector-id="api-queue"] .tx-diagram-connector-path').evaluate((path: SVGPathElement) => {
      const at = path.getPointAtLength(path.getTotalLength() * 0.25);
      const matrix = path.getScreenCTM() as DOMMatrix;
      return { x: at.x * matrix.a + at.y * matrix.c + matrix.e, y: at.x * matrix.b + at.y * matrix.d + matrix.f };
    });
    await page.mouse.click(point.x, point.y);
    const bend = editing.locator('.tx-diagram-connector-handle[data-handle="waypoint"]');
    await expect(bend).toHaveCount(1);
    await bend.focus();
    await page.keyboard.press('Delete');
    await expect(bend).toHaveCount(0);
    await editing.getByText('Orthogonal', { exact: true }).click();
    await expect(editing.locator('[data-connector-id="api-queue"]')).toHaveAttribute('data-connector-type', 'orthogonal');

    const rules = example(page, 'connection-rules');
    await rules.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await rules.getByText('Ask the host', { exact: true }).click();
    const request = await rules.locator('[data-node-id="request"]').boundingBox();
    const done = await rules.locator('[data-node-id="done"]').boundingBox();
    if (!request || !done) {
      throw new Error('rules');
    }
    await page.mouse.move(request.x + 60, request.y + 30);
    await page.mouse.move(request.x + request.width - 1, request.y + request.height / 2);
    await page.mouse.down();
    await page.mouse.move(done.x + 20, done.y + 20, { steps: 6 });
    await page.mouse.up();
    await expect(rules.locator('.status')).toHaveText('pending-approval');
    await rules.getByRole('button', { name: 'Accept' }).click();
    await expect(rules.locator('.status')).toHaveText('committed');
    await expect(rules.locator('[data-connector-id="request-done"]')).toHaveCount(1);
  });

  test('routes around nodes and follows a dragged obstacle', async ({ page }) => {
    const root = example(page, 'routing');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const status = root.locator('.status');
    await expect(status).toHaveText('3 settled · 1 not routed');
    const desk = await root.locator('[data-node-id="desk"]').boundingBox();
    if (!desk) {
      throw new Error('desk');
    }
    const before = await root.locator('[data-connector-id="request-approve"] .tx-diagram-connector-path').getAttribute('d');
    await page.mouse.move(desk.x + 40, desk.y + 60);
    await page.mouse.down();
    await page.mouse.move(desk.x + 40, desk.y + 140, { steps: 6 });
    await expect(status).toHaveText('3 provisional · 1 not routed');
    await page.mouse.up();
    await expect(status).toHaveText('3 settled · 1 not routed');
    await expect(root.locator('[data-connector-id="request-approve"] .tx-diagram-connector-path')).not.toHaveAttribute('d', before ?? '');
    await root.getByText('Route around nodes', { exact: true }).click();
    await expect(status).toHaveText('4 not routed');

    const team = example(page, 'org-bus');
    await team.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const drop = team.locator('[data-connector-id="lead-design"] .tx-diagram-connector-path');
    const middle = await drop.getAttribute('d');
    await team.getByText('Near the reports', { exact: true }).click();
    await expect(drop).not.toHaveAttribute('d', middle ?? '');
  });

  test('runs command buttons, shortcuts and the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const root = example(page, 'commands');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const undo = root.getByRole('button', { name: 'Undo', exact: true });
    await expect(undo).toBeDisabled();
    await expect(undo).toHaveAttribute('title', 'Nothing to undo.');
    const nodes = root.locator('tx-diagram-node');
    await expect(nodes).toHaveCount(3);
    const sort = await root.locator('[data-node-id="two"]').boundingBox();
    if (!sort) {
      throw new Error('sort');
    }
    await page.mouse.click(sort.x + 60, sort.y + 30);
    await root.getByRole('button', { name: 'Duplicate', exact: true }).click();
    await expect(nodes).toHaveCount(4);
    await root.locator('tx-diagram-viewport').focus();
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(nodes).toHaveCount(5);
    await page.keyboard.press('s');
    await expect(root.locator('.status')).toHaveText('Stamped 1 time');
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(nodes).toHaveCount(4);
    const connect = root.getByRole('button', { name: 'Connect', exact: true });
    await connect.click();
    await expect(connect).toHaveAttribute('aria-pressed', 'true');
    await expect(root.locator('tx-diagram-viewport')).toHaveAttribute('data-tool', 'connect');
  });

  test('groups, follows page links, edits lanes and searches', async ({ page }) => {
    const groups = example(page, 'groups');
    await groups.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const draft = await groups.locator('[data-node-id="draft"]').boundingBox();
    if (!draft) {
      throw new Error('draft');
    }
    await page.mouse.click(draft.x + 40, draft.y + 20);
    await groups.getByRole('button', { name: 'Group selection' }).click();
    await expect(groups.locator('[data-node-id="group"]')).toHaveCount(1);
    await groups.getByRole('button', { name: 'Move into team' }).click();
    await expect(groups.locator('.status')).toContainText('team holds 2');

    const pages = example(page, 'pages-and-layers');
    await pages.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const billing = await pages.locator('[data-node-id="billing"]').boundingBox();
    if (!billing) {
      throw new Error('billing');
    }
    await page.mouse.click(billing.x + 40, billing.y + 20);
    await pages.getByRole('button', { name: 'Open the linked page' }).click();
    await expect(pages.locator('[data-node-id="invoice"]')).toHaveAttribute('data-focused', 'true');
    await pages.getByText('Flow visible', { exact: true }).click();
    await expect(pages.locator('[data-node-id="invoice"]')).toHaveCount(0);

    const lanes = example(page, 'swimlanes');
    await lanes.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const sales = await lanes.locator('[data-node-id="sales"]').boundingBox();
    if (!sales) {
      throw new Error('sales');
    }
    await page.mouse.click(sales.x + 30, sales.y + sales.height - 20);
    const divider = lanes.getByRole('separator', { name: 'Resize lane Sales' });
    await divider.focus();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(lanes.locator('.status')).toContainText('Sales 180');
    await lanes.getByText('Vertical', { exact: true }).click();
    await expect(lanes.locator('.status')).toContainText('update done');

    const search = example(page, 'search');
    await search.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await search.getByRole('searchbox', { name: 'Search the page' }).fill('billing');
    await expect(search.getByRole('option')).toHaveCount(3);
    await search.getByRole('option', { name: /^Billing service/ }).click();
    await expect(search.locator('[data-node-id="billing"]')).toHaveAttribute('data-selected', 'true');
  });

  test('draws symbols and places palette items', async ({ page }) => {
    const symbols = example(page, 'symbols');
    await symbols.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(symbols.locator('tx-diagram-node[data-symbol]')).toHaveCount(13);
    await expect(symbols.locator('[data-node-id="star"]')).toHaveAttribute('data-symbol', 'app.star');

    await page.goto('/components/diagram-palette');
    const palette = page.locator('diagram-palette-palette-example');
    await palette.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await palette.getByRole('button', { name: 'Insert Process' }).click();
    await expect(palette.locator('[data-node-id="process"]')).toHaveAttribute('data-symbol', 'tectra.flowchart.process');
    const server = palette.getByRole('button', { name: 'Insert Server' });
    await server.scrollIntoViewIfNeeded();
    const from = await server.boundingBox();
    const canvas = await palette.locator('tx-diagram-viewport').boundingBox();
    if (!from || !canvas) {
      throw new Error('palette');
    }
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(canvas.x + 300, canvas.y + 300, { steps: 8 });
    await page.mouse.up();
    await expect(palette.locator('[data-node-id="server"]')).toHaveCount(1);
    await palette.getByRole('searchbox', { name: 'Search symbols' }).fill('valve');
    await expect(palette.locator('.tx-diagram-palette-item')).toHaveCount(2);
    await palette.getByRole('searchbox', { name: 'Search symbols' }).fill('');
    await palette.getByRole('button', { name: 'Save selection to the palette' }).click();
    await palette.getByRole('searchbox', { name: 'Search symbols' }).fill('saved');
    await expect(palette.getByRole('button', { name: 'Insert Saved 1' })).toHaveCount(1);
  });

  test('shows every symbol library', async ({ page }) => {
    await page.goto('/components/diagram-palette');
    const gallery = page.locator('diagram-palette-libraries-example');
    await gallery.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(gallery.locator('tx-diagram-node[data-symbol]')).toHaveCount(12);
    await gallery.getByText('P&ID process', { exact: true }).click();
    await expect(gallery.locator('tx-diagram-node[data-symbol]')).toHaveCount(8);
  });

  test('runs the full editor', async ({ page }) => {
    await page.goto('/components/diagram-editor');
    const editor = page.locator('diagram-editor-full-editor-example');
    const check = editor.locator('[data-node-id="check"]');
    await check.scrollIntoViewIfNeeded();
    const box = await check.boundingBox();
    if (!box) {
      throw new Error('check');
    }
    await page.mouse.move(box.x + 40, box.y + 20);
    await expect(editor.locator('.tx-diagram-tooltip-text')).toHaveText('Stock is reserved for 30 minutes');
    await page.mouse.click(box.x + 40, box.y + 20);
    await expect(editor.locator('.tx-diagram-floating')).toHaveCount(1);
    await expect(editor.locator('tx-diagram-inspector input[txInput]').first()).toHaveValue('Check stock');
    await editor.getByRole('button', { name: 'Show or hide the end panel' }).click();
    await expect(editor.locator('.tx-diagram-editor-sidebar[data-side="end"]')).toBeHidden();
    await check.scrollIntoViewIfNeeded();
    const again = await check.boundingBox();
    if (!again) {
      throw new Error('again');
    }
    await page.mouse.click(again.x + again.width - 20, again.y + again.height - 15, { button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(editor.locator('[data-node-id="check-copy"]')).toHaveCount(1);
    await editor.getByRole('button', { name: 'Full screen' }).click();
    await expect(editor.locator('tx-diagram-editor')).toHaveAttribute('data-full-screen', 'true');
    await page.keyboard.press('Escape');
    await expect(editor.locator('tx-diagram-editor')).not.toHaveAttribute('data-full-screen', 'true');
  });

  test('keeps large diagrams within the view budgets', async ({ page }) => {
    await page.goto('/components/diagram-performance');
    const big = page.locator('diagram-performance-ten-thousand-example');
    await big.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(big.locator('.status')).toContainText('mounted', { timeout: 30000 });
    await big.getByRole('button', { name: 'Reveal' }).click();
    await expect(big.locator('[data-node-id="n9876"]')).toHaveAttribute('data-selected', 'true');
    expect(await big.locator('tx-diagram-node').count()).toBeLessThanOrEqual(160);
    expect(await big.locator('tx-diagram-connector').count()).toBeLessThanOrEqual(301);
  });

  test('arranges diagrams with layouts, undoes them and runs them in a worker', async ({ page }) => {
    await page.goto('/components/diagram-layout');
    const layered = page.locator('diagram-layout-layered-example');
    await layered.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const design = layered.locator('[data-node-id="design"]');
    const audit = layered.locator('[data-node-id="audit"]');
    const spread = async () => {
      const [a, b] = await Promise.all([design.boundingBox(), audit.boundingBox()]);
      return a && b ? Math.round(((b.x - a.x) / a.width) * 100) : 0;
    };
    const before = await spread();
    await layered.getByRole('button', { name: 'Run layout' }).click();
    await expect(layered.getByText('Arranged. Undo puts everything back.')).toBeVisible();
    await layered.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(spread).toBe(before);

    const venn = page.locator('diagram-layout-venn-example');
    await venn.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await venn.getByText('Three sets', { exact: true }).click();
    await venn.getByRole('button', { name: 'Run layout' }).click();
    await expect(venn.locator('.status')).toHaveText('Every name is in its region.');

    const structured = page.locator('diagram-layout-structured-example');
    await structured.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await structured.getByText('Timeline', { exact: true }).click();
    await structured.getByRole('button', { name: 'Run layout' }).click();
    await expect.poll(async () => ((await structured.locator('[data-node-id="v1"]').boundingBox())?.x ?? 0) - ((await structured.locator('[data-node-id="idea"]').boundingBox())?.x ?? 0)).toBeGreaterThan(0);

    const worker = page.locator('diagram-layout-worker-example');
    await worker.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await worker.getByRole('button', { name: 'Run in a worker' }).click();
    await expect(worker.locator('.status')).toContainText('Arranged in a worker', { timeout: 15000 });
    await worker.getByText('Simulate a broken worker').click();
    await worker.getByRole('button', { name: 'Scatter' }).click();
    await worker.getByRole('button', { name: 'Run in a worker' }).click();
    await expect(worker.locator('.status')).toContainText('the main thread arranged it', { timeout: 15000 });
  });

  test('exports the canvas as SVG, PNG and print and the model without a DOM', async ({ page }) => {
    await page.goto('/components/diagram-export');
    const panel = page.locator('diagram-export-export-panel-example');
    await panel.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Download' }).click()]);
    expect(download.suggestedFilename()).toBe('release-plan.svg');
    await expect(panel.locator('.tx-diagram-output-status')).toHaveText('Saved release-plan.svg.');

    const detached = page.locator('diagram-export-detached-svg-example');
    await detached.getByRole('button', { name: 'Export SVG' }).click();
    await expect(detached.locator('img.preview')).toBeVisible();
    await detached.getByText('Card adapter').click();
    await detached.getByRole('button', { name: 'Export SVG' }).click();
    await expect(detached.locator('.status')).toContainText('pass an adapter');

    const raster = page.locator('diagram-export-raster-example');
    await raster.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await raster.getByRole('button', { name: 'Render' }).click();
    await expect(raster.locator('.status')).toContainText('in 1 image', { timeout: 10000 });
    await raster.getByText('PNG tiles', { exact: true }).click();
    await raster.getByRole('button', { name: 'Render' }).click();
    await expect(raster.locator('.status')).toContainText('in 3 images', { timeout: 10000 });

    const print = page.locator('diagram-export-print-example');
    await print.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await print.getByRole('button', { name: 'Prepare sheets' }).click();
    await expect(print.locator('.status')).toContainText('1 sheet of 297 × 210 mm are ready.');
    await print.getByRole('button', { name: 'Close' }).click();
  });

  test('edits an ER schema through the notation inspector', async ({ page }) => {
    await page.goto('/components/diagram-er');
    const root = page.locator('diagram-er-schema-example');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await root.locator('[data-node-id="orders"] .tx-diagram-compartment-header').click();
    const name = root.locator('tx-diagram-notation-inspector .tx-diagram-notation-fields > input');
    await name.fill('purchase_orders');
    await name.press('Enter');
    await expect(root.locator('[data-node-id="orders"] .tx-diagram-compartment-title')).toHaveText('purchase_orders');
    await root.getByRole('button', { name: 'Add field' }).click();
    await expect(root.locator('[data-node-id="orders"] .tx-diagram-compartment-row')).toHaveCount(5);
    await root.getByRole('button', { name: 'Undo' }).click();
    await expect(root.locator('[data-node-id="orders"] .tx-diagram-compartment-row')).toHaveCount(4);
    await expect(root.locator('.status')).toContainText('completeness warning');
  });

  test('edits a UML class model and keeps realization towards interfaces', async ({ page }) => {
    await page.goto('/components/diagram-uml');
    const root = page.locator('diagram-uml-class-model-example');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(root.locator('[data-node-id="drawable"] .tx-diagram-compartment-subtitle')).toHaveText('«interface»');
    await root.locator('[data-node-id="circle"] .tx-diagram-compartment-header').click();
    await root.getByRole('button', { name: 'Add operation' }).click();
    await expect(root.locator('[data-node-id="circle"] .tx-diagram-compartment-row')).toHaveCount(3);
    await expect(root.locator('.status')).toContainText('Revision 1');
  });

  test('edits BPMN and activity elements through the notation inspector', async ({ page }) => {
    await page.goto('/components/diagram-bpmn');
    const bpmn = page.locator('diagram-bpmn-order-process-example');
    await bpmn.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await expect(bpmn.locator('[data-node-id="late"]')).toBeVisible();
    await bpmn.locator('[data-node-id="reject"]').click();
    await expect(bpmn.locator('.tx-diagram-notation-title')).toHaveText('Task');
    const name = bpmn.locator('tx-diagram-notation-inspector .tx-diagram-notation-fields > input');
    await name.fill('Notify customer');
    await name.press('Enter');
    await expect(bpmn.locator('[data-node-id="reject"] .tx-diagram-label')).toHaveText('Notify customer');

    await page.goto('/components/diagram-activity');
    const activity = page.locator('diagram-activity-checkout-example');
    await activity.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await activity.locator('[data-node-id="ship"]').click();
    await expect(activity.locator('.tx-diagram-notation-title')).toHaveText('Action');
    await expect(activity.locator('.status')).toContainText('Revision 0');
  });

  test('moves a sequence message and lays the diagram out again', async ({ page }) => {
    await page.goto('/components/diagram-sequence');
    const root = page.locator('diagram-sequence-sign-in-example');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const path = root.locator('[data-connector-id="m2"] path').first();
    let previous = '';
    await expect
      .poll(async () => {
        const current = JSON.stringify(await path.boundingBox());
        const settled = current === previous;
        previous = current;
        return settled;
      })
      .toBe(true);
    const line = await path.boundingBox();
    if (!line) {
      throw new Error('message');
    }
    await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2);
    await expect(root.locator('.tx-diagram-notation-title')).toHaveText('Message');
    await root.getByRole('button', { name: 'Message down' }).click();
    await expect.poll(async () => Math.round((await path.boundingBox())?.y ?? 0)).toBeGreaterThan(Math.round(line.y));
    await root.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => Math.round((await path.boundingBox())?.y ?? 0)).toBe(Math.round(line.y));
  });

  test('exports BPMN XML and imports a changed copy as one undo step', async ({ page }) => {
    await page.goto('/components/diagram-bpmn');
    const root = page.locator('diagram-bpmn-xml-example');
    await root.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    await Promise.all([page.waitForEvent('download'), root.getByRole('button', { name: 'Export BPMN' }).click()]);
    const source = root.getByRole('textbox', { name: 'BPMN XML' });
    await expect(source).toHaveValue(/<bpmn:userTask id="review" name="Review request"/);
    await source.fill((await source.inputValue()).replace('Review request', 'Check request'));
    await root.getByRole('button', { name: 'Preview import' }).click();
    await expect(root.locator('.tx-diagram-bpmn-xml-status')).toContainText('6 element(s) and 6 flow(s)');
    await root.getByRole('button', { name: 'Accept' }).click();
    await expect(root.locator('[data-node-id="review"] .tx-diagram-label')).toHaveText('Check request');
    await root.getByRole('button', { name: 'Undo' }).click();
    await expect(root.locator('[data-node-id="review"] .tx-diagram-label')).toHaveText('Review request');
  });

  test('keeps the canvas usable with forced colours, touch and the keyboard alone', async ({ page, browser }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/components/diagram');
    const basic = page.locator('docs-example-frame').first().locator('tx-diagram-viewport');
    await basic.scrollIntoViewIfNeeded();
    const path = basic.locator('.tx-diagram-connector-path').first();
    await expect.poll(() => path.evaluate((element) => getComputedStyle(element).stroke)).not.toBe('none');
    expect(await basic.ariaSnapshot()).toContain('group');

    const editing = page.locator('diagram-editing-example');
    await editing.locator('tx-diagram-viewport').scrollIntoViewIfNeeded();
    const nodes = await editing.locator('tx-diagram-node').count();
    await editing.getByText('Rectangle', { exact: true }).click();
    await editing.locator('tx-diagram-viewport').focus();
    await page.keyboard.press('Enter');
    await expect(editing.locator('tx-diagram-node')).toHaveCount(nodes + 1);

    const touch = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 800 } });
    const tablet = await touch.newPage();
    await tablet.goto(page.url());
    const target = tablet.locator('diagram-editing-example [data-node-id="plan"]');
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) {
      throw new Error('node');
    }
    await tablet.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(target).toHaveAttribute('data-selected', 'true');
    await touch.close();
  });

  test('runs the showcase demos', async ({ page }) => {
    await page.goto('/components/diagram-showcase');
    const demo = (id: string) => page.locator(`diagram-showcase-${id}-example`);

    const studio = demo('automation-studio');
    await studio.getByRole('button', { name: 'Personal plan', exact: true }).click();
    await expect(studio.locator('[data-node-id="solo"]')).toHaveAttribute('data-selected', 'true');
    await expect(studio.getByRole('button', { name: 'Add step' })).toBeEnabled();

    const team = demo('team-map');
    await team.getByText('Engineering', { exact: true }).first().click();
    await expect(team.locator('[data-node-id="lu"] .card')).toHaveClass(/dim/);
    await team.locator('[data-node-id="tom"]').click();
    await expect(team.getByRole('status')).toContainText('Tom Ricci → Ivo Brandt → Maya Ortiz');

    const system = demo('system-architecture');
    await system.getByRole('button', { name: 'Auto arrange' }).click();
    await expect(system.getByRole('button', { name: 'Undo' })).toBeEnabled();

    const walk = demo('process-walkthrough');
    await walk.getByText('Needs review', { exact: true }).first().click();
    await walk.getByRole('button', { name: 'Step', exact: true }).click();
    await walk.getByRole('button', { name: '4 · Contact customer' }).click();
    await expect(walk.getByRole('status')).toHaveText('Step 4 of 5: Contact customer');
    await expect(walk.locator('[data-node-id="contact"]')).toHaveAttribute('data-selected', 'true');

    const planner = demo('delivery-planner');
    await expect(planner.getByRole('status')).toContainText('Release on day 12');
    await planner.getByRole('button', { name: 'Delay interface by 2 days' }).click();
    await expect(planner.getByRole('status')).toContainText('Release on day 14');
    await planner.getByRole('button', { name: 'Undo' }).click();
    await expect(planner.getByRole('status')).toContainText('Release on day 12');
  });

  test('runs the example applications', async ({ page }) => {
    await page.goto('/components/diagram-examples');
    const example = (id: string) => page.locator(`diagram-examples-${id}-example`);

    const seats = example('seat-map');
    await seats.getByRole('button', { name: 'B2, free' }).click();
    await expect(seats.getByRole('status')).toHaveText('B2 · 1 of 4 · total €38');

    const pipeline = example('data-pipeline');
    await pipeline.getByRole('button', { name: 'Run' }).click();
    await expect(pipeline.locator('tx-message')).toContainText('Held for review needs exactly one input.');
    await pipeline.getByRole('button', { name: 'Connect the review step' }).click();
    await expect(pipeline.locator('tx-message')).toHaveCount(0);
    await expect(pipeline.locator('[data-node-id="review"] .count')).toHaveText('2 rows');

    const puzzle = example('mirror-puzzle');
    for (const mirror of ['A', 'B', 'C']) {
      await puzzle.getByRole('button', { name: `Turn mirror ${mirror}` }).click();
    }
    await expect(puzzle.getByRole('status')).toHaveText('Solved — the sensor is lit.');

    const org = example('org-chart');
    await org.getByRole('button', { name: 'Hide the team of Ada Moss' }).click();
    await expect(org.locator('tx-diagram-node')).toHaveCount(8);
    await org.getByRole('button', { name: 'Show the 3 people in the team of Ada Moss' }).click();
    await expect(org.locator('tx-diagram-node')).toHaveCount(11);

    const sorter = example('parcel-sorter');
    await sorter.getByText('North closed', { exact: true }).click();
    await sorter.getByRole('button', { name: 'Sort all' }).click();
    await expect(sorter.locator('[data-node-id="overflow"]')).toContainText('3 parcels');

    const rack = example('rack-builder');
    await rack.getByRole('button', { name: 'Storage 4U' }).click();
    await expect(rack.getByText('Power 1170 of 2000 W · 7 of 12U used')).toBeVisible();

    const circuit = example('signal-studio');
    await expect(circuit.getByRole('status')).toContainText('Lamp is on');
    await circuit.getByRole('button', { name: 'Switch C' }).click();
    await expect(circuit.getByRole('status')).toContainText('Lamp is off');

    const board = example('workshop-board');
    await board.getByRole('button', { name: 'Vote for Demo day every month' }).click();
    await expect(board.getByRole('status')).toHaveText('13 votes on 5 notes');

    const floor = example('floor-planner');
    await floor.getByRole('button', { name: 'Add room' }).click();
    await expect(floor.getByRole('status')).toHaveText('6 rooms · 85.0 m² in total');
  });

  test('puts the editor regions into the shell sidebars', async ({ page }) => {
    await page.goto('/components/diagram-editor');
    const editor = page.locator('diagram-editor-full-editor-example tx-diagram-editor');
    await editor.scrollIntoViewIfNeeded();
    await expect(editor.locator('.tx-diagram-editor-sidebar[data-side="start"] tx-diagram-pages')).toHaveCount(1);
    await expect(editor.locator('.tx-diagram-editor-sidebar[data-side="end"] tx-diagram-inspector')).toHaveCount(1);
    const canvas = await editor.locator('tx-diagram-viewport').boundingBox();
    const frame = await editor.boundingBox();
    expect(canvas && frame && canvas.y - frame.y).toBeLessThan(160);
  });
});
