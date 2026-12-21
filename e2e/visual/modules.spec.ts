import { expect, test } from './fixtures';

test.describe('module pages', () => {
  test('the diagram module has its own page, sidebar and live demos', async ({ page }) => {
    await page.goto('/components/button');
    const modules = page.getByRole('list', { name: 'Modules' });
    await expect(modules.getByRole('link', { name: 'Diagram', exact: true })).toBeVisible();
    await expect(page.locator('.docs-nav__group', { hasText: 'BPMN diagram' })).toHaveCount(0);

    await modules.getByRole('link', { name: 'Diagram', exact: true }).click();
    await expect(page).toHaveURL(/\/diagram$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Diagram' })).toBeVisible();
    await expect(page.locator('.docs-nav__module-head')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'All docs' })).toBeVisible();

    const stage = page.locator('.stage');
    await expect(stage.locator('diagram-showcase-automation-studio-example')).toBeVisible();
    await stage.getByRole('tab', { name: 'Delivery planner' }).click();
    await expect(stage.locator('diagram-showcase-delivery-planner-example')).toBeVisible();
    await expect(stage.getByRole('link', { name: 'Open the code' })).toHaveAttribute('href', '/components/diagram-showcase#delivery-planner');

    await page.locator('.card', { hasText: 'Processes with XML in and out' }).click();
    await expect(page).toHaveURL(/\/components\/diagram-bpmn$/);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Diagram' })).toBeVisible();
    await expect(page.locator('.docs-nav__link--active')).toHaveText('BPMN diagram');
    await expect(page.locator('.header__link--active')).toHaveCount(0);

    await page.getByRole('link', { name: 'All docs' }).click();
    await expect(page).toHaveURL(/\/docs$/);
    await expect(page.getByRole('list', { name: 'Modules' })).toBeVisible();
  });

  test('get started stays on the module page', async ({ page }) => {
    await page.goto('/diagram');
    await page.getByRole('link', { name: 'Get started' }).click();
    await expect(page).toHaveURL(/\/diagram#get-started$/);
    await expect(page.locator('#get-started')).toBeInViewport();
  });

  test('the charts module shows its dashboards and pages', async ({ page }) => {
    await page.goto('/components/line-chart');
    await expect(page.locator('.docs-nav__module-head')).toContainText('Charts');
    await page.locator('.docs-nav__module-head').click();
    await expect(page).toHaveURL(/\/charts$/);
    const stage = page.locator('.stage');
    await expect(stage.locator('charts-showcase-revenue-example tx-line-chart')).toBeVisible();
    await stage.getByRole('tab', { name: 'Cash flow' }).click();
    await expect(stage.locator('charts-showcase-cash-flow-example tx-sankey-chart')).toBeVisible();
    await page.locator('.card', { hasText: 'Candles, spread and rank' }).click();
    await expect(page).toHaveURL(/\/components\/candlestick-chart$/);
    await expect(page.locator('.docs-nav__link--active')).toHaveText('Candlestick Chart');
  });

  test('the text editor module posts a comment and opens without accordion motion', async ({ page }) => {
    await page.goto('/docs');
    await page.evaluate(() => {
      (window as unknown as { motion: string[] }).motion = [];
      document.addEventListener('transitionstart', (event) => (window as unknown as { motion: string[] }).motion.push((event.target as HTMLElement).className), true);
    });
    await page.getByRole('list', { name: 'Modules' }).getByRole('link', { name: 'Text editor', exact: true }).click();
    await expect(page).toHaveURL(/\/editor$/);
    await expect(page.locator('.docs-nav__group', { hasText: 'Editor content' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { motion: string[] }).motion.filter((name) => String(name).includes('docs-nav__collapse')))).toEqual([]);
    const stage = page.locator('.stage');
    await stage.getByRole('tab', { name: 'Comments', exact: true }).click();
    const comments = stage.locator('editor-showcase-comments-example');
    await comments.locator('.ProseMirror').click();
    await page.keyboard.type('Looks good to me');
    await comments.getByRole('button', { name: 'Post' }).click();
    await expect(comments.locator('.comment')).toHaveCount(3);
    await expect(comments.locator('.comment').last()).toContainText('Looks good to me');
  });

  test('the code editor module previews the playground', async ({ page }) => {
    await page.goto('/code-editor');
    const stage = page.locator('.stage');
    await expect(stage.locator('code-editor-showcase-playground-example .preview')).toBeVisible();
    await expect.poll(() => stage.locator('code-editor-showcase-playground-example .preview').evaluate((element) => element.shadowRoot?.textContent ?? '')).toContain('Quarterly report');
    await stage.getByRole('tab', { name: 'Config', exact: true }).click();
    await expect(stage.locator('code-editor-showcase-config-example tx-tag')).toHaveCount(4);
  });

  test('hides empty tabs and shows accessibility notes', async ({ page }) => {
    await page.goto('/components/stop-propagation');
    await expect(page.getByRole('tab', { name: 'Accessibility' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Theming' })).toHaveCount(0);
    await page.goto('/components/progress-bar');
    await page.getByRole('tab', { name: 'Accessibility' }).click();
    await expect(page.locator('docs-a11y-tab')).toContainText('progressbar');
  });

  test('utilities, blocks and QR are modules with demos from their pages', async ({ page }) => {
    await page.goto('/utilities');
    const stage = page.locator('.stage');
    await expect(stage.getByRole('tab', { name: 'Validators', exact: true })).toHaveAttribute('aria-selected', 'true');
    await stage.getByRole('tab', { name: 'Polling', exact: true }).click();
    await expect(stage.getByRole('link', { name: 'Open the code' })).toHaveAttribute('href', '/components/polling#job');
    await page.goto('/blocks');
    await expect(page.locator('.docs-nav__link', { hasText: 'QR Code' })).toHaveCount(0);
    await page.locator('.stage').getByRole('tab', { name: 'Kanban', exact: true }).click();
    await expect(page.locator('.stage tx-kanban')).toBeVisible();
    await page.goto('/qr');
    await expect(page.locator('.stage tx-qr-code').first()).toBeVisible();
    await page.goto('/components/stop-propagation');
    await expect(page.locator('.docs-nav__module-head')).toContainText('Utilities');
  });

  test('search still finds the pages of a module', async ({ page }) => {
    await page.goto('/components/button');
    await page.getByRole('searchbox', { name: 'Search docs' }).fill('sequence');
    await expect(page.locator('.docs-nav__link', { hasText: 'Sequence diagram' })).toBeVisible();
  });
});
