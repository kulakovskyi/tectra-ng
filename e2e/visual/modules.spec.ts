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

  test('search still finds the pages of a module', async ({ page }) => {
    await page.goto('/components/button');
    await page.getByRole('searchbox', { name: 'Search docs' }).fill('sequence');
    await expect(page.locator('.docs-nav__link', { hasText: 'Sequence diagram' })).toBeVisible();
  });
});
