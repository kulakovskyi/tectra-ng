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

  test('search still finds the pages of a module', async ({ page }) => {
    await page.goto('/components/button');
    await page.getByRole('searchbox', { name: 'Search docs' }).fill('sequence');
    await expect(page.locator('.docs-nav__link', { hasText: 'Sequence diagram' })).toBeVisible();
  });
});
