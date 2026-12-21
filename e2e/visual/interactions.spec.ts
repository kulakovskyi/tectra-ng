import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { layoutViewport } from './helpers';

test('select panel is opaque and selects with the keyboard', async ({ page }) => {
  await page.goto('/components/select');
  const trigger = page.locator('tx-select .tx-select__trigger').first();
  await trigger.click();
  const panel = page.locator('.tx-select__panel');
  await expect(panel).toBeVisible();
  const background = await panel.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('.tx-select__option--active')).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(trigger).toContainText('Lviv');
});

test('example anchors stay on the page and put the example in the address', async ({ page }) => {
  await page.goto('/components/select');
  const title = page.locator('#filter .example__anchor');
  await expect(title).toHaveAttribute('href', '/components/select#filter');
  await expect(page.locator('.toc__link', { hasText: 'Virtual scroll' })).toHaveAttribute(
    'href',
    '/components/select#virtual-scroll',
  );
  await title.click();
  await expect(page).toHaveURL(/\/components\/select#filter$/);
  await expect(page.locator('main h1').first()).toHaveText('Select');
  await page.locator('.toc__link', { hasText: 'Virtual scroll' }).click();
  await expect(page).toHaveURL(/\/components\/select#virtual-scroll$/);
  await expect
    .poll(() =>
      page
        .locator('#virtual-scroll')
        .evaluate((element) => Math.round(element.getBoundingClientRect().top)),
    )
    .toBe(116);
  await expect(page.locator('.toc__link', { hasText: 'Virtual scroll' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('main h1').first()).toHaveText('Select');
});

test('a link with an example anchor opens the page at that example below the header', async ({
  page,
}) => {
  await page.goto('/components/select#virtual-scroll');
  await expect(page.locator('main h1').first()).toHaveText('Select');
  await expect
    .poll(() =>
      page
        .locator('#virtual-scroll')
        .evaluate((element) => Math.round(element.getBoundingClientRect().top)),
    )
    .toBe(116);
  await expect(page.locator('.toc__link', { hasText: 'Virtual scroll' })).toHaveAttribute(
    'aria-current',
    'location',
  );
});

test('a module page opens at an example anchor below the header', async ({ page }) => {
  await page.goto('/components/code-editor#search');
  await expect(page.locator('main h1').first()).toHaveText('Code editor');
  await expect(page.locator('.toc__link')).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator('#search')
        .evaluate((element) => Math.round(element.getBoundingClientRect().top)),
    )
    .toBe(116);
});

test('example code opens without moving the preview', async ({ page }) => {
  await page.goto('/components/button');
  const example = page.locator('docs-example-frame').first();
  const preview = example.locator('.example__preview');
  const before = await preview.boundingBox();
  await example.getByRole('button', { name: 'Show code' }).click();
  await expect(example.locator('.example__code')).toHaveClass(/example__code--open/);
  await expect(example.locator('pre')).toBeVisible();
  expect(await preview.boundingBox()).toEqual(before);
});

test('example code shows the template and the full file in tabs', async ({ page }) => {
  await page.goto('/components/key-filter');
  const example = page.locator('docs-example-frame', { hasText: 'More presets' });
  await example.getByRole('button', { name: 'Show code' }).click();
  const htmlTab = example.getByRole('tab', { name: 'HTML' });
  await expect(htmlTab).toHaveAttribute('aria-selected', 'true');
  const panel = example.getByRole('tabpanel');
  await expect(panel).toContainText('<tx-fluid');
  await expect(panel).not.toContainText('@Component');
  await expect(panel.locator('.hljs-name').first()).toBeVisible();
  await htmlTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(example.getByRole('tab', { name: 'TypeScript' })).toBeFocused();
  await expect(panel).toContainText('@Component');
  await expect(panel).not.toContainText('<tx-fluid');
  await panel.getByRole('button', { name: /Show template/ }).click();
  await expect(panel).toContainText('<tx-fluid');
  const widest = await panel.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(widest).toBeLessThanOrEqual(0);
});

test('navigation keeps the page heading in place', async ({ page }) => {
  await page.goto('/components/button');
  const heading = page.locator('main h1');
  const start = await heading.boundingBox();
  for (const link of ['Select', 'Installation', 'Badge']) {
    await page.getByRole('link', { name: link, exact: true }).first().click();
    await expect(heading).toHaveText(link);
    await page.waitForTimeout(300);
    const box = await heading.boundingBox();
    expect(Math.round(box?.y ?? 0)).toBe(Math.round(start?.y ?? 0));
  }
});

test('icon-only buttons are square', async ({ page }) => {
  await page.goto('/components/button');
  const sizes = await page
    .locator('.tx-button--icon-only')
    .evaluateAll((buttons) =>
      buttons.map((button) => ({
        width: Math.round(button.getBoundingClientRect().width),
        height: Math.round(button.getBoundingClientRect().height),
      })),
    );
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) {
    expect(size.width).toBe(size.height);
  }
});

test('theme toggle switches to dark', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-tx-theme', 'dark');
});

test('overlay opens on the asked side and closes on Escape', async ({ page }) => {
  await page.goto('/core/overlay');
  const origin = page.getByRole('button', { name: 'top', exact: true });
  await origin.click();
  const panel = page.locator('.tx-overlay-pane .panel');
  await expect(panel).toHaveAttribute('data-placement', 'top');
  const originBox = await origin.boundingBox();
  const panelBox = await panel.boundingBox();
  expect((panelBox?.y ?? 0) + (panelBox?.height ?? 0)).toBeLessThanOrEqual(originBox?.y ?? 0);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.getByText('Last close:')).toContainText('escape');
});

test('overlay flips when there is no room', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 520 });
  await page.goto('/core/overlay');
  const origin = page.getByRole('button', { name: 'top', exact: true });
  const headerBottom = await page
    .locator('.header')
    .evaluate((header) => header.getBoundingClientRect().bottom);
  await origin.evaluate(
    (element, top) =>
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - top),
    headerBottom + 16,
  );
  await origin.dispatchEvent('click');
  await expect(page.locator('.tx-overlay-pane .panel')).toHaveAttribute('data-placement', 'bottom');
});

test('locale switches built-in texts at runtime', async ({ page }) => {
  await page.goto('/core/locale');
  await page.getByRole('combobox', { name: 'Language' }).click();
  await page.getByRole('option', { name: 'Українська (ua)' }).click();
  await expect(page.locator('.facts').first()).toContainText('1 з 5');
  await page.getByRole('combobox', { name: /Open me/ }).click();
  await expect(page.locator('.tx-select__empty')).toHaveText('Нічого не знайдено');
});

test('select panel opens clear of the sticky header, rides with its field and slides under the header', async ({
  page,
}) => {
  await page.goto('/core/locale');
  const trigger = page.locator('tx-select .tx-select__trigger').first();
  const panel = page.locator('.tx-select__panel');
  const headerBottom = await page
    .locator('.header')
    .evaluate((header) => header.getBoundingClientRect().bottom);
  const scrollTriggerTo = (top: number) =>
    trigger.evaluate(
      (element, target) => window.scrollBy(0, element.getBoundingClientRect().top - target),
      top,
    );

  await scrollTriggerTo(headerBottom + 8);
  await trigger.click();
  await expect(panel).toBeVisible();
  expect(
    await panel.evaluate((element) => element.getBoundingClientRect().top),
  ).toBeGreaterThanOrEqual(headerBottom);

  const field = await trigger.elementHandle();
  const gap = () =>
    panel.evaluate(
      (element, origin) =>
        element.getBoundingClientRect().top - (origin as Element).getBoundingClientRect().bottom,
      field,
    );
  const opened = await gap();
  await scrollTriggerTo(headerBottom - 60);
  await expect.poll(gap).toBeCloseTo(opened, 0);
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const clipTop = await panel.evaluate((element) => {
    const layer = element.closest('.cdk-overlay-pane')?.parentElement as Element;
    return (
      parseFloat(getComputedStyle(layer).clipPath.replace('inset(', '')) +
      layer.getBoundingClientRect().top
    );
  });
  expect(Math.abs(clipTop - headerBottom)).toBeLessThan(1);
});

test('select panel opens clear of the stuck tab bar', async ({ page }) => {
  await page.goto('/components/select');
  await expect(page.locator('docs-example-frame').nth(1)).toBeVisible();
  const main = await page.locator('main').boundingBox();
  await page.mouse.move((main?.x ?? 400) + 200, 400);
  await page.mouse.wheel(0, 700);
  const tabsBar = page.locator('.tabs-bar');
  await expect
    .poll(() => tabsBar.evaluate((bar) => Math.round(bar.getBoundingClientRect().top)))
    .toBe(56);
  const chromeBottom = await tabsBar.evaluate((bar) => bar.getBoundingClientRect().bottom);
  const trigger = page.locator('docs-example-frame').nth(1).locator('.tx-select__trigger').first();
  const panel = page.locator('.tx-select__panel');
  await trigger.evaluate(
    (element, target) => window.scrollBy(0, element.getBoundingClientRect().top - target),
    chromeBottom + 8,
  );
  await trigger.click();
  await expect(panel).toBeVisible();
  expect(
    await panel.evaluate((element) => element.getBoundingClientRect().top),
  ).toBeGreaterThanOrEqual(chromeBottom);
});

test('message closes and field errors are linked to their fields', async ({ page }) => {
  await page.goto('/components/message');
  const closable = page.locator('message-closable-example');
  await closable.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(closable.locator('tx-message')).toHaveCount(0);
  await expect(closable.getByRole('button', { name: 'Show again' })).toBeVisible();

  const form = page.locator('message-field-error-example');
  const email = form.locator('#error-email');
  await form.getByRole('button', { name: 'Create account' }).click();
  const error = form.locator('tx-field-error').first();
  await expect(error).toHaveText('This field is required');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  const errorId = await error.getAttribute('id');
  await expect(email).toHaveAttribute('aria-describedby', new RegExp(`\\b${errorId}\\b`));
  await email.fill('ann@site.dev');
  await expect(error.locator('.tx-field-message__text')).toHaveCount(0);
});

test('field wires label, hint and error to the control it contains', async ({ page }) => {
  await page.goto('/components/field');
  const horizontal = page.locator('field-horizontal-example');
  await horizontal.getByText('Display name').click();
  await expect(horizontal.locator('input')).toBeFocused();
  const labelRight = await horizontal
    .locator('tx-label')
    .first()
    .evaluate((element) => element.getBoundingClientRect().right);
  const inputLeft = await horizontal
    .locator('input')
    .evaluate((element) => element.getBoundingClientRect().left);
  expect(labelRight).toBeLessThanOrEqual(inputLeft);

  const form = page.locator('field-validation-example');
  await form.getByRole('button', { name: 'Continue' }).click();
  const trigger = form.getByRole('combobox');
  await expect(trigger).toHaveAttribute('aria-invalid', 'true');
  const errorId = await form.locator('tx-field-error').nth(1).getAttribute('id');
  await expect(trigger).toHaveAttribute('aria-describedby', new RegExp(`\\b${errorId}\\b`));
  await expect(form.locator('tx-field-error').nth(1)).toHaveText('This field is required');
});

test('textarea grows with the text, stops at its limit and counts characters', async ({ page }) => {
  await page.goto('/components/textarea');
  const field = page.locator('textarea-auto-resize-example textarea');
  const start = await field.evaluate((element) => element.getBoundingClientRect().height);
  await field.fill('one\ntwo\nthree\nfour');
  await expect
    .poll(() => field.evaluate((element) => element.getBoundingClientRect().height))
    .toBeGreaterThan(start);
  await field.fill(Array.from({ length: 30 }, (_, index) => `line ${index}`).join('\n'));
  await expect
    .poll(() => field.evaluate((element) => Math.round(element.getBoundingClientRect().height)))
    .toBe(220);
  await expect(field).toHaveCSS('overflow-y', 'auto');

  const counter = page.locator('textarea-counter-example');
  await counter.locator('textarea').fill('Hello');
  await expect(counter.locator('tx-textarea-counter')).toHaveText('5 / 160');
});

test('textarea follows the resize handle smoothly', async ({ page }) => {
  await page.goto('/components/textarea');
  const field = page.locator('textarea-basic-example textarea');
  await field.scrollIntoViewIfNeeded();
  const box = await field.boundingBox();
  const x = (box?.x ?? 0) + (box?.width ?? 0) - 3;
  const y = (box?.y ?? 0) + (box?.height ?? 0) - 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const heights: number[] = [];
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(x, y + step * 10);
    heights.push(
      await field.evaluate((element) => Math.round(element.getBoundingClientRect().height)),
    );
  }
  await page.mouse.up();
  for (let index = 1; index < heights.length; index += 1) {
    expect(heights[index]).toBeGreaterThan(heights[index - 1]);
  }
  expect(heights[heights.length - 1] - (box?.height ?? 0)).toBeGreaterThan(70);
});

test('checkbox toggles with Space and its label; select all fills the group', async ({ page }) => {
  await page.goto('/components/checkbox');
  const basic = page.locator('checkbox-basic-example');
  const box = basic.getByRole('checkbox', { name: 'Remember me on this device' });
  await expect(box).toBeChecked();
  await basic.getByText('Remember me on this device').click();
  await expect(box).not.toBeChecked();
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();

  const group = page.locator('checkbox-group-example');
  const selectAll = group.getByRole('checkbox', { name: 'Select all' });
  expect(await selectAll.evaluate((element: HTMLInputElement) => element.indeterminate)).toBe(true);
  await selectAll.click();
  for (const name of ['View pages', 'Edit pages', 'Publish', 'Manage billing']) {
    await expect(group.getByRole('checkbox', { name })).toBeChecked();
  }
  await expect(group.locator('.hint')).toContainText('"view", "edit", "publish", "billing"');

  const tile = page.locator('checkbox-tiles-example tx-checkbox').first();
  await tile.locator('.tx-checkbox__description').click();
  await expect(tile.getByRole('checkbox')).toBeChecked();
});

test('radio group moves with arrow keys and is named by its field', async ({ page }) => {
  await page.goto('/components/radio-button');
  const group = page.locator('radio-button-group-example');
  const standard = group.getByRole('radio', { name: 'Standard — 3 to 5 days' });
  await standard.focus();
  await page.keyboard.press('ArrowDown');
  await expect(group.getByRole('radio', { name: 'Express — next day' })).toBeChecked();
  await expect(group.getByRole('radio', { name: 'Express — next day' })).toBeFocused();
  await expect(group.locator('.hint')).toHaveText('Value: express');

  const form = page.locator('radio-button-form-example');
  await expect(form.getByRole('radiogroup', { name: 'How did you hear about us?' })).toBeVisible();
  await form.getByRole('button', { name: 'Continue' }).click();
  await expect(form.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
});

test('toggle switch is a switch that toggles with Space and its label', async ({ page }) => {
  await page.goto('/components/toggle-switch');
  const basic = page.locator('toggle-switch-basic-example');
  const wifi = basic.getByRole('switch', { name: 'Wi-Fi' });
  await expect(wifi).toBeChecked();
  await wifi.focus();
  await page.keyboard.press('Space');
  await expect(wifi).not.toBeChecked();
  await expect(basic.locator('.hint')).toHaveText('Value: false');
  await basic.getByText('Wi-Fi').click();
  await expect(wifi).toBeChecked();
  const handle = basic.locator('.tx-toggle-switch__handle');
  const track = basic.locator('.tx-toggle-switch__track');
  const handleRight = await handle.evaluate((element) => element.getBoundingClientRect().right);
  const trackRight = await track.evaluate((element) => element.getBoundingClientRect().right);
  expect(trackRight - handleRight).toBeLessThan(4);
});

test('password shows the text, grades it under the field and floats its label', async ({
  page,
}) => {
  await page.goto('/components/password');
  const meter = page.locator('password-meter-example');
  const input = meter.getByLabel('New password');
  await input.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await input.fill('Abcdef12');
  const panel = page.locator('.tx-password__panel');
  await expect(panel.locator('.tx-password__info')).toHaveText('Strong');
  const inputBox = await input.evaluate((element) => element.getBoundingClientRect().toJSON());
  const panelBox = await panel.evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(Math.round(panelBox.width)).toBe(Math.round(inputBox.width));
  expect(panelBox.top).toBeGreaterThanOrEqual(inputBox.bottom);
  await expect(meter.locator('.hint')).toHaveText('Strength: strong');
  await meter.getByRole('button', { name: 'Show password' }).click();
  await expect(input).toHaveAttribute('type', 'text');
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  const float = page.locator('password-float-label-example');
  const label = float.locator('label[for="password-float"]');
  const restTop = await label.evaluate((element) => element.getBoundingClientRect().top);
  await float.locator('input').fill('secret');
  await float.locator('input').blur();
  await expect
    .poll(() => label.evaluate((element) => element.getBoundingClientRect().top))
    .toBeLessThan(restTop);
});

test('otp moves between cells while typing, deleting and pasting', async ({ page }) => {
  await page.goto('/components/input-otp');
  const otp = page.locator('input-otp-integer-only-example');
  const cells = otp.locator('input');
  await cells.first().focus();
  await page.keyboard.type('12x3');
  await expect(cells.nth(3)).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(cells.nth(2)).toBeFocused();
  await expect(cells.nth(2)).toHaveValue('');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '3 4 5 6');
    document.activeElement?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(otp.locator('.hint')).toHaveText('Completed: 123456');
  await expect(cells.nth(5)).toBeFocused();
});

test('input mask formats typing, skips literals on Backspace and clears incomplete values', async ({
  page,
}) => {
  await page.goto('/components/input-mask');
  const phone = page.locator('input-mask-phone-example');
  const input = phone.getByLabel('Phone');
  await input.click();
  await page.keyboard.type('5012345');
  await expect(input).toHaveValue('+380 (50) 123-45-__');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(input).toHaveValue('+380 (50) 12_-__-__');
  await page.keyboard.type('34567');
  await expect(phone.locator('.hint')).toHaveText('Value: +380 (50) 123-45-67');
  await input.blur();
  await expect(input).toHaveValue('+380 (50) 123-45-67');

  const clearing = page.getByLabel('Clears when incomplete');
  await clearing.click();
  await page.keyboard.type('12');
  await clearing.blur();
  await expect(clearing).toHaveValue('');
  const keeping = page.getByLabel('Keeps partial input');
  await keeping.click();
  await page.keyboard.type('12');
  await keeping.blur();
  await expect(keeping).toHaveValue('12');
});

test('input number groups while typing, keeps the caret and repeats a held button', async ({
  page,
}) => {
  await page.goto('/components/input-number');
  const basic = page.locator('input-number-basic-example');
  const visitors = basic.getByRole('spinbutton', { name: 'Visitors' });
  await visitors.fill('');
  await visitors.pressSequentially('1234567');
  await expect(visitors).toHaveValue('1,234,567');
  await expect(basic.locator('.hint')).toHaveText('Model: 1234567');
  await visitors.press('Home');
  await visitors.press('ArrowRight');
  await visitors.pressSequentially('9');
  await expect(visitors).toHaveValue('19,234,567');
  expect(await visitors.evaluate((element: HTMLInputElement) => element.selectionStart)).toBe(2);
  await visitors.press('ArrowUp');
  await expect(basic.locator('.hint')).toHaveText('Model: 19234568');

  const stacked = page
    .locator('input-number-buttons-example')
    .getByRole('spinbutton', { name: 'Stacked' });
  const increase = page
    .locator('input-number-buttons-example tx-input-number')
    .first()
    .getByRole('button', { name: 'Increase' });
  await increase.hover();
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  const held = Number(await stacked.inputValue());
  expect(held).toBeGreaterThan(22);

  const locale = page.locator('input-number-locale-example');
  await locale.getByRole('button', { name: /Locale/ }).click();
  await expect(locale.getByRole('spinbutton')).toHaveValue('25 000,75');
  await locale.getByRole('button', { name: /Locale/ }).click();
  await expect(locale.getByRole('spinbutton')).toHaveValue('25,000.75');
});

test('rating previews on hover, rates with keys and is named by its field', async ({ page }) => {
  await page.goto('/components/rating');
  const basic = page.locator('rating-basic-example');
  const slider = basic.getByRole('slider', { name: 'Rate this article' });
  await expect(slider).toHaveAttribute('aria-valuetext', '4 of 5');
  const stars = basic.locator('.tx-rating__star');
  await stars.nth(1).hover();
  await expect(basic.locator('tx-rating')).toHaveClass(/tx-rating--preview/);
  await stars.nth(1).click();
  await expect(basic.locator('.hint')).toHaveText('Value: 2');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(basic.locator('.hint')).toHaveText('Value: 4');
  await page.keyboard.press('Delete');
  await expect(basic.locator('.hint')).toHaveText('Value: none');

  const half = page.locator('rating-half-example');
  const third = half.locator('.tx-rating__star').nth(2);
  const box = await third.evaluate((element) => element.getBoundingClientRect().toJSON());
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2);
  await expect(half.locator('.hint')).toHaveText('Value: 2.5');

  await expect(
    page.locator('rating-form-example').getByRole('slider', { name: 'How was your support chat?' }),
  ).toBeVisible();
});

test('knob follows a drag along the dial, steps with keys and stops at its limit', async ({
  page,
}) => {
  await page.goto('/components/knob');
  const basic = page.locator('knob-basic-example');
  const knob = basic.getByRole('slider', { name: 'Volume' });
  const box = await knob.evaluate((element) => element.getBoundingClientRect().toJSON());
  await page.mouse.move(box.x + box.width / 2, box.y + 4);
  await page.mouse.down();
  await expect(basic.locator('.hint')).toHaveText('Value: 50');
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(basic.locator('.hint')).toHaveText(/Value: 8[2-4]/);
  await knob.focus();
  await page.keyboard.press('Home');
  await expect(basic.locator('.hint')).toHaveText('Value: 0');
  await page.keyboard.press('PageUp');
  await expect(knob).toHaveAttribute('aria-valuenow', '10');

  const limit = page.locator('knob-limit-example').getByRole('slider');
  await limit.focus();
  await page.keyboard.press('End');
  await expect(limit).toHaveAttribute('aria-valuenow', '20');
});

test('slider follows a drag, jumps to a track click and keeps a range in order', async ({
  page,
}) => {
  await page.goto('/components/slider');
  await page.locator('main h1').first().waitFor();
  await page.waitForLoadState('networkidle');
  const basic = page.locator('slider-basic-example');
  const track = basic.locator('.tx-slider__track');
  const box = await track.evaluate((element) => element.getBoundingClientRect().toJSON());
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
  await expect(basic.locator('.hint')).toHaveText('Value: 75');
  const handle = basic.getByRole('slider', { name: 'Volume' });
  await expect(handle).toBeFocused();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(basic.locator('.hint')).toHaveText('Value: 20');
  const handleCenter = await handle.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.left + rect.width / 2;
  });
  expect(Math.abs(handleCenter - (box.x + box.width * 0.2))).toBeLessThan(2);

  const range = page.locator('slider-range-example');
  const from = range.getByRole('slider', { name: 'Price, from' });
  await from.focus();
  await page.keyboard.press('End');
  await expect(range.locator('.hint')).toHaveText('$600 – $650');
  await page.keyboard.press('Home');
  await expect(range.locator('.hint')).toHaveText('$0 – $650');
});

test('password generator fills and reveals the password field', async ({ page }) => {
  await page.goto('/components/password-generator');
  const example = page.locator('password-generator-password-example');
  const input = example.getByLabel('New password');
  await expect(input).toHaveAttribute('type', 'password');
  await example.getByRole('button', { name: 'Generate' }).click();
  await expect(input).toHaveAttribute('type', 'text');
  const first = await input.inputValue();
  expect(first).toHaveLength(16);
  await example.getByRole('button', { name: 'Generate' }).click();
  await expect(input).not.toHaveValue(first);
  const token = page.locator('password-generator-control-example');
  await token.getByRole('button', { name: 'New token' }).click();
  await expect(token.getByLabel('API token')).toHaveValue(/^[A-Za-z2-9]{32}$/);
});

test('overlay badge sits on the corner and is read with its button', async ({ page }) => {
  await page.goto('/components/overlay-badge');
  const example = page.locator('overlay-badge-basic-example');
  const inbox = example.getByRole('button', { name: 'Inbox' });
  await expect(inbox).toHaveAccessibleDescription('unread messages');
  const badge = example.locator('tx-badge').first();
  const [button, mark] = await Promise.all(
    [inbox, badge].map((locator) =>
      locator.evaluate((element) => element.getBoundingClientRect().toJSON()),
    ),
  );
  expect(Math.abs(mark.x + mark.width / 2 - (button.x + button.width))).toBeLessThan(2);
  expect(Math.abs(mark.y + mark.height / 2 - button.y)).toBeLessThan(2);
  await example.getByRole('button', { name: 'Add message' }).click();
  await expect(badge).toHaveText('5');
});

test('pill is removed from its button with the keyboard', async ({ page }) => {
  await page.goto('/components/pill');
  const example = page.locator('pill-removable-example');
  await expect(example.locator('tx-pill')).toHaveCount(4);
  await example.getByRole('button', { name: 'Remove design' }).focus();
  await page.keyboard.press('Delete');
  await expect(example.locator('tx-pill')).toHaveCount(3);
  await example.getByRole('button', { name: 'Remove frontend' }).click();
  await expect(example.locator('tx-pill')).toHaveCount(2);
  await expect(example.locator('tx-pill').first()).toHaveText(/accessibility/);
});

test('tag copies its text and chip is removed with the keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/tag');
  const tags = page.locator('tag-copyable-example');
  await tags.getByRole('button', { name: 'Copy' }).first().click();
  await expect(tags.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page.locator('body > tx-toast')).toContainText('Copied ord_8F2KQ1');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ord_8F2KQ1');

  await page.goto('/components/chip');
  const chips = page.locator('chip-removable-example');
  await chips.getByRole('button', { name: 'Remove taras@example.com' }).focus();
  await page.keyboard.press('Backspace');
  await expect(chips.locator('tx-chip')).toHaveCount(2);
  await expect(chips.locator('tx-chip').nth(1)).toHaveText(/team@example.com/);
});

test('progress bar grows with the value and reports it', async ({ page }) => {
  await page.goto('/components/progress-bar');
  const live = page.locator('progress-bar-live-example');
  const bar = live.getByRole('progressbar', { name: 'Upload' });
  await expect(bar).toHaveAttribute('aria-valuenow', '0');
  await live.getByRole('button', { name: 'Upload' }).click();
  await expect(bar).toHaveAttribute('aria-valuenow', '100', { timeout: 5000 });
  await expect(bar).toHaveAttribute('data-severity', 'success');
  await expect
    .poll(() =>
      bar.evaluate((element) => {
        const track = element.querySelector('.tx-progress-bar__track') as HTMLElement;
        const value = element.querySelector('.tx-progress-bar__value') as HTMLElement;
        return Math.round(
          (value.getBoundingClientRect().width / track.getBoundingClientRect().width) * 100,
        );
      }),
    )
    .toBe(100);
  await expect(
    page.locator('progress-bar-indeterminate-example').getByRole('progressbar'),
  ).toHaveAttribute('aria-busy', 'true');
});

test('skeleton stands in while content loads and is hidden from screen readers', async ({
  page,
}) => {
  await page.goto('/components/skeleton');
  const example = page.locator('skeleton-loading-example');
  await example.getByRole('button', { name: 'Reload' }).click();
  await expect(example.locator('.box')).toHaveAttribute('aria-busy', 'true');
  await expect(example.locator('tx-skeleton').first()).toHaveAttribute('aria-hidden', 'true');
  await expect(example.getByRole('heading', { name: 'Quarterly report' })).toBeVisible({
    timeout: 4000,
  });
  await expect(example.locator('tx-skeleton')).toHaveCount(0);
});

test('avatar falls back to initials and a group shows +N', async ({ page }) => {
  await page.goto('/components/avatar');
  const fallback = page.locator('avatar-fallback-example');
  await expect(fallback.locator('.hint')).toHaveText('The photo failed — initials instead');
  await expect(fallback.getByRole('img', { name: 'Kateryna Moroz' })).toHaveText('KM');
  const group = page
    .locator('avatar-group-example')
    .getByRole('group', { name: 'Project members' });
  await expect(group.getByRole('img')).toHaveCount(4);
  const more = group.getByRole('button', { name: '3 more' });
  await expect(more).toHaveText('+3');

  await group.getByRole('img', { name: 'Taras Shevchuk' }).hover();
  await expect(page.locator('tx-tooltip')).toHaveText('Taras Shevchuk');
  await expect(group.getByRole('img', { name: 'Taras Shevchuk' })).not.toHaveAttribute('title');

  await more.click();
  const list = page.getByRole('dialog', { name: '3 more' });
  await expect(list.getByRole('listitem')).toContainText([
    'Sofia Melnyk',
    'Andrii Koval',
    'Daria Lysenko',
  ]);
  const [origin, panel] = await Promise.all(
    [more, list].map((locator) =>
      locator.evaluate((element) => element.getBoundingClientRect().toJSON()),
    ),
  );
  expect(panel.top).toBeGreaterThanOrEqual(origin.bottom);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(more).toBeFocused();

  await group.getByRole('button', { name: 'Invite' }).click();
  await expect(group.getByRole('button', { name: '4 more' })).toHaveText('+4');
});

test('panel collapses by click and keyboard and hides its content', async ({ page }) => {
  await page.goto('/components/panel');
  const example = page.locator('panel-toggleable-example');
  const region = example.getByRole('region', { name: 'Advanced settings' });
  const toggle = region.getByRole('button', { name: 'Advanced settings' });
  const content = region.getByText('Cache lifetime, request limits and webhooks.');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(content).toBeHidden();
  const controls = await toggle.getAttribute('aria-controls');
  await expect(region.locator(`#${controls}`)).toHaveAttribute('inert', '');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(content).toBeVisible();
  await expect(example.locator('.status')).toHaveText('Expanded');
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect
    .poll(() =>
      region.locator(`#${controls}`).evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBe(0);
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
});

test('a panel keeps wide content inside its own width', async ({ page }) => {
  await page.goto('/components/panel');
  const panel = page.locator('tx-panel:not(.tx-panel--toggleable)').first();
  const widths = await panel.evaluate((element) => {
    const wide = document.createElement('div');
    wide.style.width = '3000px';
    element.querySelector('.tx-panel__body')?.appendChild(wide);
    const inner =
      element.querySelector('.tx-panel__collapse-inner')?.getBoundingClientRect().width ?? Infinity;
    const host = element.getBoundingClientRect().width;
    wide.remove();
    return { inner, host };
  });
  expect(widths.inner).toBeLessThanOrEqual(widths.host);
});

test('a link puts its copy button before the link on request', async ({ page }) => {
  await page.goto('/components/link');
  const links = page.locator('link-copy-position-example tx-link');
  await expect(links).toHaveCount(3);
  const boxes = await links.evaluateAll((elements) =>
    elements.map((element) => ({
      copy: element.querySelector('.tx-link__copy')?.getBoundingClientRect().left ?? Infinity,
      anchor: element.querySelector('.tx-link__anchor')?.getBoundingClientRect().left ?? -Infinity,
    })),
  );
  for (const box of boxes) expect(box.copy).toBeLessThan(box.anchor);
  expect(new Set(boxes.map((box) => box.copy)).size).toBe(1);
});

test('fieldset collapses from its legend and keeps the legend naming the group', async ({
  page,
}) => {
  await page.goto('/components/fieldset');
  const example = page.locator('fieldset-toggleable-example');
  const group = example.getByRole('group', { name: 'Billing address' });
  const toggle = group.getByRole('button', { name: 'Billing address' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(group.getByRole('textbox', { name: 'Street' })).toBeVisible();
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(example.locator('.status')).toHaveText('Collapsed');
  await expect(group.getByRole('textbox', { name: 'Street' })).toBeHidden();
  await toggle.click();
  await expect(group.getByRole('textbox', { name: 'Street' })).toBeVisible();
});

test('divider is a separator with its orientation', async ({ page }) => {
  await page.goto('/components/divider');
  const vertical = page.locator('divider-vertical-example').getByRole('separator').first();
  await expect(vertical).toHaveAttribute('aria-orientation', 'vertical');
  const box = await vertical.boundingBox();
  expect(box?.height).toBeGreaterThan(30);
});

test('highlight text follows the search and ignores accents', async ({ page }) => {
  await page.goto('/components/highlight-text');
  const example = page.locator('highlight-text-basic-example');
  await expect(example.locator('mark')).toHaveText(['Café', 'cafe', 'café']);
  await example.getByLabel('Search').fill('RIVER');
  await expect(example.locator('mark')).toHaveText(['river']);
  const list = page.locator('highlight-text-search-list-example');
  await list.getByLabel('Search cities').fill('kh');
  await expect(list.getByRole('listitem')).toHaveText(['Kharkiv']);
  await expect(list.locator('mark')).toHaveText('Kh');
});

test('link copies itself, opens web links in a new tab and router links in the app', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/link');
  const basic = page
    .locator('link-basic-example')
    .getByRole('link', { name: /docs\.example\.com/ });
  await expect(basic).toHaveAttribute('href', 'https://docs.example.com');
  await expect(basic).toHaveAttribute('target', '_blank');
  await expect(basic).toHaveAccessibleName('docs.example.com (opens in a new tab)');
  const copy = page.locator('link-copy-example');
  await copy.getByRole('button', { name: 'Copy email' }).click();
  await expect(page.locator('body > tx-toast')).toContainText('Copied billing@example.com');
  await expect(copy.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('billing@example.com');
  const nav = page.locator('link-icon-links-example').getByRole('navigation', { name: 'Account' });
  await expect(nav.getByRole('link', { name: 'Link' })).toHaveAttribute('aria-current', 'page');
  await page.locator('link-router-link-example').getByRole('link', { name: 'avatars' }).click();
  await expect(page).toHaveURL(/\/components\/avatar$/);
  await expect(page.locator('main h1').first()).toHaveText('Avatar');
});

test('amount and status icon read well in tables', async ({ page }) => {
  await page.goto('/components/amount');
  const table = page.locator('amount-in-a-table-example').getByRole('table', { name: 'Orders' });
  await expect(table.getByRole('row').nth(1)).toContainText('$1,290.00');
  await expect(table.locator('[data-sign="negative"]')).toHaveText('-12');
  await page.goto('/components/status-icon');
  const domains = page
    .locator('status-icon-in-a-table-example')
    .getByRole('table', { name: 'Domains' });
  const row = domains.getByRole('row').nth(2);
  await expect(row.getByRole('img', { name: 'Yes', exact: true })).toBeVisible();
  await expect(row.getByRole('img', { name: 'No certificate' })).toHaveAttribute(
    'title',
    'No certificate',
  );
});

test('sidebar searches, collapses groups and keeps the current page in view', async ({ page }) => {
  await page.goto('/components/panel');
  const sidebar = page.getByRole('navigation', { name: 'Documentation' });
  const current = sidebar.getByRole('link', { name: 'Panel', exact: true });
  await expect(current).toHaveAttribute('aria-current', 'page');
  await expect(current).toBeInViewport();
  const form = sidebar.getByRole('button', { name: /Form/ });
  await form.click();
  await expect(form).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar.getByRole('link', { name: 'Checkbox' })).toBeHidden();
  await page.reload();
  await expect(sidebar.getByRole('button', { name: /Form/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(sidebar.getByRole('link', { name: 'Panel', exact: true })).toBeInViewport();
  await page.locator('main h1').first().click();
  await page.keyboard.press('/');
  const search = sidebar.getByRole('searchbox', { name: 'Search docs' });
  await expect(search).toBeFocused();
  await search.fill('progress');
  await expect(sidebar.locator('.docs-nav__status')).toHaveText('2 results');
  await expect(sidebar.getByRole('link')).toHaveText(['ProgressBar', 'ProgressSpinner']);
  await search.press('Enter');
  await expect(page).toHaveURL(/\/components\/progress-bar$/);
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await sidebar.getByRole('button', { name: /Form/ }).click();
  await expect(sidebar.getByRole('link', { name: 'Checkbox' })).toBeVisible();
});

test('category pages link every component and are reached from the breadcrumbs', async ({
  page,
}) => {
  await page.goto('/components/checkbox');
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await crumbs.getByRole('link', { name: 'Form' }).click();
  await expect(page).toHaveURL(/\/categories\/form$/);
  await expect(
    page
      .locator('main')
      .getByRole('link', { name: /^Checkbox/ })
      .first(),
  ).toBeVisible();
  await page
    .locator('main')
    .getByRole('link', { name: /^Checkbox/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/components\/checkbox$/);
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Components' })
    .click();
  await expect(page).toHaveURL(/\/components$/);
  await expect(page.locator('main h1')).toHaveText('Angular components');
  const listed = await page
    .locator('docs-sidebar .docs-nav__link[href^="/components/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  const cards = await page
    .locator('main .card')
    .evaluateAll((links) =>
      links.map(
        (link) => link.getAttribute('href') ?? link.querySelector('a')?.getAttribute('href'),
      ),
    );
  expect(listed.filter((href) => !cards.includes(href))).toEqual([]);
  expect(cards).toContain('/components/sankey-chart');
});

test('a page of a module leads back to its module from the breadcrumbs', async ({ page }) => {
  await page.goto('/components/sankey-chart');
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Charts' })
    .click();
  await expect(page).toHaveURL(/\/charts$/);
  await expect(page.locator('main h1').first()).toHaveText('Charts');
});

test('typing in the sidebar search keeps the page where it was scrolled', async ({ page }) => {
  await page.goto('/components/table');
  await expect(page.locator('docs-example-frame').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 3000));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(3000);
  const search = page
    .getByRole('navigation', { name: 'Documentation' })
    .getByRole('searchbox', { name: 'Search docs' });
  await search.focus();
  await search.pressSequentially('button');
  await expect(search).toHaveValue('button');
  expect(await page.evaluate(() => window.scrollY)).toBe(3000);
});

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('overlay ends its enter animation exactly where it stays', async ({ page }) => {
    await page.goto('/core/overlay');
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (
        this: Element,
        ...args: Parameters<Element['animate']>
      ) {
        const animation = animate.apply(this, args);
        if (this.closest('.tx-overlay-pane') && animation.timeline === document.timeline) {
          animation.pause();
          (window as unknown as { txEnter?: Animation }).txEnter ??= animation;
        }
        return animation;
      };
    });
    await page.getByRole('button', { name: 'bottom', exact: true }).click();
    const pane = page.locator('.tx-overlay-pane');
    await page.waitForFunction(() => !!(window as unknown as { txEnter?: Animation }).txEnter);
    const [nearEnd, final] = await pane.evaluate((element) => {
      const animation = (window as unknown as { txEnter: Animation }).txEnter;
      animation.currentTime = Number(animation.effect?.getComputedTiming().duration) - 1;
      const before = element.getBoundingClientRect().top;
      animation.finish();
      return [before, element.getBoundingClientRect().top];
    });
    expect(Math.abs(nearEnd - final)).toBeLessThan(1);
  });

  test('tooltip grows out of its arrow, which stays on the middle of the button', async ({
    page,
  }) => {
    await page.goto('/components/tooltip');
    const button = page
      .locator('tooltip-icon-buttons-example')
      .getByRole('button', { name: 'Duplicate', exact: true });
    await expect(button).toBeVisible();
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (
        this: Element,
        ...args: Parameters<Element['animate']>
      ) {
        const animation = animate.apply(this, args);
        if (this.localName === 'tx-tooltip') {
          animation.pause();
          (window as unknown as { txPop: Animation }).txPop = animation;
        }
        return animation;
      };
    });
    await button.hover();
    const tooltip = page.locator('tx-tooltip');
    await expect(tooltip).toHaveCount(1);
    await page.waitForFunction(() => !!(window as unknown as { txPop?: Animation }).txPop);
    const frames = await tooltip.evaluate(
      (element, origin) => {
        const animation = (window as unknown as { txPop: Animation }).txPop;
        const duration = Number(animation.effect?.getComputedTiming().duration);
        const center = (target: Element) => {
          const box = target.getBoundingClientRect();
          return { x: box.left + box.width / 2, bottom: box.bottom };
        };
        const arrow = element.querySelector('.tx-tooltip__arrow') as Element;
        const samples = [0.1, 0.3, 0.6, 1].map((part) => {
          animation.currentTime = duration * part;
          return center(arrow);
        });
        animation.finish();
        return { samples, origin: center(origin as Element) };
      },
      await button.elementHandle(),
    );
    for (const sample of frames.samples) {
      expect(Math.abs(sample.x - frames.origin.x)).toBeLessThan(0.5);
    }
    const settled = frames.samples[frames.samples.length - 1].bottom;
    for (const sample of frames.samples) {
      expect(Math.abs(sample.bottom - settled)).toBeLessThan(1);
    }
  });

  test('flipped tooltip keeps its arrow side while it fades out', async ({ page }) => {
    await page.goto('/components/tooltip');
    await page.locator('main h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    const origin = page
      .locator('tooltip-placements-example')
      .getByRole('button', { name: 'bottom', exact: true });
    await expect(origin).toBeVisible();
    await expect
      .poll(() =>
        origin.evaluate((element) => {
          const height = document.documentElement.clientHeight;
          window.scrollTo({
            top: element.getBoundingClientRect().bottom + window.scrollY - height + 12,
            behavior: 'instant',
          });
          return height - element.getBoundingClientRect().bottom;
        }),
      )
      .toBeLessThan(14);
    const box = await origin.boundingBox();
    await page.mouse.move(
      (box?.x ?? 0) + (box?.width ?? 0) / 2,
      (box?.y ?? 0) + (box?.height ?? 0) / 2,
    );
    const tooltip = page.locator('tx-tooltip');
    await expect(tooltip).toHaveAttribute('data-side', 'top');
    await page.waitForTimeout(250);
    const watch = tooltip.evaluate(
      (element) =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          const tick = () => {
            if (!element.isConnected) {
              resolve(seen);
              return;
            }
            seen.push(element.getAttribute('data-side') ?? '');
            requestAnimationFrame(tick);
          };
          tick();
        }),
    );
    await page.waitForTimeout(50);
    await page.mouse.move(0, 0);
    const sides = await watch;
    expect(sides.length).toBeGreaterThan(1);
    expect(new Set(sides)).toEqual(new Set(['top']));
  });

  for (const how of ['mask', 'Escape'] as const) {
    test(`drawer slides out when it is closed with the ${how}`, async ({ page }) => {
      await page.goto('/components/drawer');
      await page.locator('drawer-basic-example').getByRole('button').first().click();
      const panel = page.locator('.tx-dialog');
      await expect(panel).toBeVisible();
      await page.waitForTimeout(400);
      const watch = panel.evaluate(
        (element) =>
          new Promise<number[]>((resolve) => {
            const lefts: number[] = [];
            const tick = () => {
              if (!element.isConnected) {
                resolve(lefts);
                return;
              }
              lefts.push(element.getBoundingClientRect().left);
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
      );
      await page.waitForTimeout(50);
      if (how === 'mask') {
        await page.mouse.click(40, 450);
      } else {
        await page.keyboard.press('Escape');
      }
      const lefts = await watch;
      const moving = new Set(lefts.map(Math.round));
      expect(moving.size).toBeGreaterThan(2);
      await expect(panel).toHaveCount(0);
    });
  }

  test('overlay fades out before it is removed', async ({ page }) => {
    await page.goto('/core/overlay');
    await page.getByRole('button', { name: 'bottom', exact: true }).click();
    const panel = page.locator('.tx-overlay-pane');
    await expect(panel).toHaveCount(1);
    await page.waitForTimeout(250);
    await panel.evaluate((pane) => {
      const animate = Element.prototype.animate;
      const fades: number[] = [];
      (window as unknown as { txFades: number[] }).txFades = fades;
      Element.prototype.animate = function (
        this: Element,
        ...args: Parameters<Element['animate']>
      ) {
        const [keyframes] = args;
        if (pane.contains(this) && Array.isArray(keyframes) && keyframes.length) {
          fades.push(Number(keyframes[keyframes.length - 1].opacity ?? 1));
        }
        return animate.apply(this, args);
      };
    });
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { txFades: number[] }).txFades),
    ).toContain(0);
  });

  test('select panel fades out before it is removed', async ({ page }) => {
    await page.goto('/components/select');
    await page.locator('tx-select .tx-select__trigger').first().click();
    const panel = page.locator('.tx-select__panel');
    await expect(panel).toBeVisible();
    await page.waitForTimeout(250);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveCount(0);
  });
});

test('API tab shows a type and a default for every input', async ({ page }) => {
  for (const name of ['button', 'select', 'toggle-button', 'badge']) {
    await page.goto(`/components/${name}`);
    await page.getByRole('tab', { name: 'API' }).click();
    const rows = page.locator('docs-table').first().locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    const types = await rows.locator('td:nth-child(2)').allInnerTexts();
    expect(types.length).toBeGreaterThan(0);
    expect(
      types.filter((type) => type.trim() === '—'),
      `${name}: inputs without a type`,
    ).toEqual([]);
  }
});

test('fields share the form-field look: filled and invalid', async ({ page }) => {
  await page.goto('/components/input');
  const outlined = page.getByRole('textbox', { name: 'Outlined', exact: true });
  const filled = page.getByRole('textbox', { name: 'Filled', exact: true });
  const background = (locator: typeof outlined) =>
    locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await background(filled)).not.toBe(await background(outlined));

  const email = page.getByRole('textbox', { name: 'Email', exact: true });
  await expect(email).not.toHaveAttribute('aria-invalid');
  await email.focus();
  await email.blur();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  const danger = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--tx-danger-base').trim(),
  );
  const probe = await page.evaluate((color) => {
    const element = document.createElement('span');
    element.style.color = color;
    document.body.appendChild(element);
    const value = getComputedStyle(element).color;
    element.remove();
    return value;
  }, danger);
  await expect
    .poll(() => email.evaluate((element) => getComputedStyle(element).borderTopColor))
    .toBe(probe);
});

test('icon field makes room for icons and the clear button works', async ({ page }) => {
  await page.goto('/components/icon-field');
  const search = page.getByRole('textbox', { name: 'Search' }).first();
  const plain = await page.evaluate(() =>
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--tx-form-field-padding-x'),
    ),
  );
  const paddingLeft = await search.evaluate((element) =>
    parseFloat(getComputedStyle(element).paddingLeft),
  );
  expect(paddingLeft).toBeGreaterThan(plain + 10);

  const field = page.locator('icon-field-clear-example');
  await field.getByRole('button', { name: 'Clear' }).click();
  await expect(field.getByText('Value: —')).toBeVisible();
  await expect(field.getByRole('button', { name: 'Clear' })).toHaveCount(0);
});

test('key filter blocks typing and cleans paste', async ({ page }) => {
  await page.goto('/components/key-filter');
  const pint = page.getByRole('textbox', { name: 'pint', exact: true });
  await pint.click();
  await page.keyboard.type('1a2-b3');
  await expect(pint).toHaveValue('123');

  const positive = page.getByRole('textbox', { name: 'Positive' });
  await positive.click();
  await page.keyboard.type('12.5.7');
  await expect(positive).toHaveValue('12.57');

  const latin = page.getByRole('textbox', { name: 'Latin' });
  await latin.focus();
  await latin.evaluate((element) => {
    const event = new ClipboardEvent('paste', {
      clipboardData: new DataTransfer(),
      cancelable: true,
      bubbles: true,
    });
    event.clipboardData?.setData('text', 'ab-c1д_e');
    element.dispatchEvent(event);
  });
  await expect(latin).toHaveValue('ab-c_e');
});

test('input group joins borders', async ({ page }) => {
  await page.goto('/components/input-group');
  const input = page.getByRole('textbox', { name: 'Site' });
  const radii = await input.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderTopLeftRadius, style.borderTopRightRadius];
  });
  expect(radii).toEqual(['0px', '0px']);
});

test('input group squares the joined corners of a select and a number field', async ({ page }) => {
  await page.goto('/components/input-group');
  const corners = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.borderTopLeftRadius !== '0px', style.borderTopRightRadius !== '0px'];
    });
  const example = page.locator('input-group-select-example');
  expect(await corners(example.locator('.tx-select__box'))).toEqual([true, false]);
  expect(await corners(example.getByRole('textbox', { name: 'Domain' }))).toEqual([false, true]);
  expect(await corners(page.locator('input-group-text-example tx-input-number input'))).toEqual([
    false,
    false,
  ]);
});

test('input group quantity stepper changes the value', async ({ page }) => {
  await page.goto('/components/input-group');
  const quantity = page.getByRole('textbox', { name: 'Quantity' });
  await expect(quantity).toHaveValue('3');
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(quantity).toHaveValue('5');
  await page.getByRole('button', { name: 'Less' }).click();
  await expect(quantity).toHaveValue('4');
  await page.getByRole('textbox', { name: 'Keyword' }).fill('tectra');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Searched: tectra')).toBeVisible();
});

test('float label moves up on focus and stays up with a value', async ({ page }) => {
  await page.goto('/components/label');
  const input = page.locator('#float-over');
  const label = page.locator('label[for="float-over"]');
  const restingTop = await label.evaluate((element) => element.getBoundingClientRect().top);
  await input.focus();
  await expect
    .poll(() => label.evaluate((element) => element.getBoundingClientRect().top))
    .toBeLessThan(restingTop - 10);
  await input.fill('Ann');
  await input.blur();
  await expect(input).toHaveClass(/tx-input--filled/);
  await expect
    .poll(() => label.evaluate((element) => element.getBoundingClientRect().top))
    .toBeLessThan(restingTop - 10);
});

test('resting float labels sit in the middle of their field and hosts hug the field', async ({
  page,
}) => {
  await page.goto('/components/label');
  await expect(page.locator('#label-select-city')).toBeVisible();
  const layout = await page.evaluate(() =>
    ['float-over', 'float-on', 'label-select-city'].map((id) => {
      const field = document.getElementById(id) as HTMLElement;
      const host = field.closest('tx-float-label') as HTMLElement;
      const label = host.querySelector(':scope > label') as HTMLElement;
      const fieldBox = (field.closest('tx-select') ?? field).getBoundingClientRect();
      const labelBox = label.getBoundingClientRect();
      return {
        id,
        hostExtra: host.getBoundingClientRect().height - fieldBox.height,
        offset: labelBox.top + labelBox.height / 2 - (fieldBox.top + fieldBox.height / 2),
        fieldHeight: fieldBox.height,
      };
    }),
  );
  for (const item of layout) {
    expect(Math.abs(item.hostExtra), item.id).toBeLessThan(1);
    expect(Math.abs(item.offset), item.id).toBeLessThan(1.5);
    expect(item.fieldHeight, item.id).toBeCloseTo(layout[0].fieldHeight, 0);
  }
});

test('labels name their fields', async ({ page }) => {
  await page.goto('/components/label');
  await page.locator('#basic').getByText('Full name', { exact: true }).click();
  await expect(page.locator('#label-basic-name')).toBeFocused();
  await expect(page.getByRole('combobox', { name: 'City' })).toBeVisible();
});

test('getting started offers ng add as one command and copies it', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/getting-started');
  const quick = page.getByRole('region', { name: 'One command' });
  await expect(quick.locator('.command__text')).toHaveText('ng add tectra-ng');
  await quick.getByRole('button', { name: 'Copy the ng add command' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('ng add tectra-ng');
});

test('getting started lists every imported package for pnpm and with picked packages', async ({
  page,
}) => {
  await page.goto('/getting-started');
  const install = page.locator('.step').first();
  const command = install.locator('.command__text');
  const note = install.locator('.panel__note');
  await expect(command).toHaveText('npm install tectra-ng');
  await expect(note).toHaveCount(0);

  await install.getByRole('tab', { name: 'pnpm', exact: true }).click();
  await expect(command).toContainText(
    'pnpm add tectra-ng @tectra-ng/tokens @tectra-ng/themes @tectra-ng/core @tectra-ng/icons',
  );
  await expect(command).toContainText(
    '@tectra-ng/ui @tectra-ng/charts @tectra-ng/utils @tectra-ng/blocks',
  );
  await expect(note).toBeVisible();

  await install.getByRole('tab', { name: 'Pick packages' }).click();
  await expect(command).toHaveText(
    'pnpm add @tectra-ng/ui @tectra-ng/core @tectra-ng/themes @tectra-ng/icons @tectra-ng/blocks',
  );
});

test('theme picker in the header swaps primary, surface and theme, remembers them and switches the ripple', async ({
  page,
}) => {
  await page.goto('/getting-started');
  const variable = (name: string) =>
    page.evaluate(
      (key) => getComputedStyle(document.documentElement).getPropertyValue(key).trim(),
      name,
    );
  const primaryBefore = await variable('--tx-primary-base');

  await page.getByRole('button', { name: 'Theme settings' }).click();
  const panel = page.getByRole('dialog', { name: 'Theme settings' });
  await expect(panel).toBeVisible();

  await panel.getByRole('radio', { name: 'Violet' }).click();
  await expect(panel.getByRole('radio', { name: 'Violet' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(await variable('--tx-primary-base')).not.toBe(primaryBefore);

  await panel.getByRole('radio', { name: 'Zinc' }).click();
  expect(await variable('--tx-surface-500')).toBe('#71717a');

  await panel.getByRole('radio', { name: 'Violet' }).press('ArrowRight');
  await expect(panel.getByRole('radio', { name: 'Purple' })).toBeFocused();
  await expect(panel.getByRole('radio', { name: 'Purple' })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  const radiusBefore = await variable('--tx-form-field-border-radius');
  await panel.getByRole('radio', { name: 'Edge' }).click();
  expect(await variable('--tx-form-field-border-radius')).not.toBe(radiusBefore);

  await panel.getByRole('switch').click();
  await expect(panel.getByRole('switch')).not.toBeChecked();

  await page.reload();
  expect(await variable('--tx-surface-500')).toBe('#71717a');
  await page.getByRole('button', { name: 'Theme settings' }).click();
  await expect(page.getByRole('radio', { name: 'Edge' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch')).not.toBeChecked();
  await page.evaluate(() => localStorage.removeItem('tx-docs-theme'));
});

test.describe('dark mode switch with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('reveals the whole page in one circle, without colour transitions, and is remembered', async ({
    page,
  }) => {
    await page.goto('/components/select');
    await expect(page.locator('docs-example-frame').first()).toBeVisible();
    await page.getByRole('button', { name: 'Dark theme' }).click();
    const during = await page.evaluate(() => ({
      names: ['.header', '.sidebar', '.content'].map(
        (selector) =>
          getComputedStyle(document.querySelector(selector) as Element).viewTransitionName,
      ),
      transition: getComputedStyle(document.querySelector('.docs-nav__link') as Element)
        .transitionDuration,
    }));
    expect(during.names).toEqual(['none', 'none', 'none']);
    expect(during.transition).toBe('0s');
    await expect(page.locator('html')).not.toHaveClass(/docs-theme-switch/);
    await expect(page.locator('html')).toHaveAttribute('data-tx-theme', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-tx-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe('');

    await page.getByRole('button', { name: 'Light theme' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-tx-theme', 'light');
  });
});

test('icons stroke slider changes the stroke and the header shows the package version', async ({
  page,
}) => {
  await page.goto('/icons');
  const slider = page.getByRole('slider', { name: /Stroke/ });
  const stroke = () =>
    page
      .locator('.tiles')
      .evaluate((element) =>
        getComputedStyle(element).getPropertyValue('--tx-icon-stroke-width').trim(),
      );
  expect(await stroke()).toBe('1.75');
  await slider.focus();
  await slider.press('ArrowRight');
  await expect.poll(stroke).toBe('2');
  await expect(page.getByText('Stroke 2', { exact: true })).toBeVisible();

  const { version } = JSON.parse(
    readFileSync(join(__dirname, '../../packages/tectra-ng/package.json'), 'utf8'),
  ) as { version: string };
  await expect(page.locator('.logo__version')).toHaveText(`v${version}`);
});

test('icons page selects an icon, filters the sets and loads flags on demand', async ({ page }) => {
  await page.goto('/icons');
  const inspector = page.getByRole('region', { name: 'Selected icon' });
  await page.getByRole('textbox', { name: 'Search' }).fill('trash');
  await page.locator('.tile', { hasText: 'trash' }).first().click();
  await expect(inspector.locator('code')).toHaveText('<tx-icon name="trash" />');

  await page.getByRole('tab', { name: /Brands/ }).click();
  await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('trash');
  await page.getByRole('textbox', { name: 'Search' }).fill('git');
  await expect(page.locator('.tile')).toHaveCount(1);

  await page.getByRole('tab', { name: /Flags/ }).click();
  await page.getByRole('textbox', { name: 'Search' }).fill('ukraine');
  const flag = page.getByRole('button', { name: 'Copy ua, Ukraine' });
  await expect(flag.locator('.tx-country__flag--image')).toBeVisible();
});

test('logo mark follows the primary and the favicon follows the picker', async ({ page }) => {
  await page.goto('/getting-started');
  const header = page.locator('.header');
  const tile = header.locator('.logo-mark__tile');
  await expect(header.locator('.logo-mark__block')).toHaveCount(5);
  const tileFill = () => tile.evaluate((element) => getComputedStyle(element).fill);
  const before = await tileFill();
  const favicon = page.locator('link[rel="icon"][type="image/svg+xml"]');
  expect(await favicon.getAttribute('href')).toBe('/favicon.svg');

  await page.getByRole('button', { name: 'Theme settings' }).click();
  await page
    .getByRole('dialog', { name: 'Theme settings' })
    .getByRole('radio', { name: 'Rose' })
    .click();
  await expect.poll(tileFill).not.toBe(before);
  expect(await favicon.getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
  await page.evaluate(() => localStorage.removeItem('tx-docs-theme'));
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 } });

  test('a side panel without room drops below its element and stays on screen with the arrow on it', async ({
    page,
  }) => {
    await page.goto('/components/popover');
    const trigger = page
      .locator('popover-arrow-example')
      .getByRole('button', { name: 'right', exact: true });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const pane = page.locator('.tx-popover-pane').last();
    await expect(pane).toHaveClass(/tx-placement-bottom/);
    const { width } = await layoutViewport(page);
    const box = await pane.boundingBox();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(7);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width - 7);
    const arrow = await pane.locator('.tx-popover__arrow').boundingBox();
    const origin = await trigger.boundingBox();
    const arrowCenter = (arrow?.x ?? 0) + (arrow?.width ?? 0) / 2;
    expect(arrowCenter).toBeGreaterThan(origin?.x ?? 0);
    expect(arrowCenter).toBeLessThan((origin?.x ?? 0) + (origin?.width ?? 0));
  });

  test('a popover keeps its distance to the button while the page scrolls', async ({ page }) => {
    await page.goto('/components/popover');
    const trigger = page.locator('popover-basic-example').getByRole('button', { name: 'Share' });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const pane = page.locator('.tx-popover-pane').last();
    await expect(pane).toBeVisible();
    const gap = () =>
      Promise.all([pane.boundingBox(), trigger.boundingBox()]).then(([panel, origin]) =>
        Math.round((panel?.y ?? 0) - (origin?.y ?? 0)),
      );
    const opened = await gap();
    await page.mouse.wheel(0, 120);
    await expect.poll(gap).toBe(opened);
  });

  test('doc tables stack into cards without sideways scrolling', async ({ page }) => {
    await page.goto('/components/popover');
    await page.getByRole('tab', { name: 'Theming' }).click();
    const table = page.locator('.doc-table').first();
    await expect(table).toBeVisible();
    expect(await table.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    await expect(table.getByRole('columnheader', { name: 'Variable' })).toBeAttached();
  });

  test('the overlay placement buttons fit their labels', async ({ page }) => {
    await page.goto('/core/overlay');
    const buttons = page.locator('.compass button');
    await expect(buttons).toHaveCount(12);
    const clipped = await buttons.evaluateAll(
      (elements) => elements.filter((element) => element.scrollWidth > element.clientWidth).length,
    );
    expect(clipped).toBe(0);
  });
});

test('avatar editor opens the photo menu and asks before removing', async ({ page }) => {
  await page.goto('/components/avatar-editor');
  const root = page.locator('avatar-editor-basic-example');
  await root.getByRole('button', { name: 'Photo actions' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['Change photo', 'Remove']);
  await menu.getByRole('menuitem', { name: 'Remove' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Delete photo');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(root.locator('.tx-avatar-editor__loader')).toBeVisible();
  await expect(root.getByRole('button', { name: 'Upload photo' })).toBeVisible();
});

test('tag list opens the hidden tags from +N', async ({ page }) => {
  await page.goto('/components/tag-list');
  const root = page.locator('tag-list-basic-example tx-tag-list').first();
  await expect(root.locator('tx-tag')).toHaveText(['Travel', 'Photography', 'Mountains', '+3']);
  await root.getByRole('button', { name: '3 more' }).click();
  await expect(page.locator('.tx-tag-list__popover tx-tag')).toHaveText([
    'Hiking',
    'Gear',
    'Autumn',
  ]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.tx-tag-list__popover')).toHaveCount(0);
  await expect(root.getByRole('button', { name: '3 more' })).toBeFocused();
});

test('copy buttons turn the copy icon into a check', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/components/tag');
  const button = page.locator('tag-copyable-example .tx-tag__copy').first();
  const opacity = (selector: string) =>
    button.locator(selector).evaluate((element) => getComputedStyle(element).opacity);
  expect(await opacity('.tx-copy-swap__icon--done')).toBe('0');
  await button.click();
  await expect.poll(() => opacity('.tx-copy-swap__icon--done')).toBe('1');
  await expect.poll(() => opacity('.tx-copy-swap__icon--idle')).toBe('0');
});

test.describe('overlay arrows', () => {
  const arrowGeometry = (arrowSelector: string, panelSelector: string) => async (pane: Locator) =>
    pane.evaluate(
      (element, selectors) => {
        const arrow = element.querySelector(selectors.arrow) as HTMLElement;
        const panel = element.querySelector(selectors.panel) as HTMLElement;
        const box = arrow.getBoundingClientRect();
        const frame = panel.getBoundingClientRect();
        const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius);
        return {
          center: box.left + box.width / 2,
          left: frame.left,
          right: frame.right,
          radius,
          size: arrow.offsetWidth,
        };
      },
      { arrow: arrowSelector, panel: panelSelector },
    );

  test('the split button menu points its arrow at the menu button, clear of the rounded corner', async ({
    page,
  }) => {
    await page.goto('/components/split-button');
    const button = page.locator('split-button-basic-example .tx-split-button__menu-button');
    await button.click();
    const pane = page
      .locator('.tx-overlay-pane')
      .filter({ has: page.locator('.tx-menu-popup') })
      .last();
    await expect(pane.getByRole('menu')).toBeVisible();
    const origin = await button.boundingBox();
    const geometry = await arrowGeometry('.tx-menu-popup__arrow', 'tx-menu-list')(pane);
    expect(Math.abs(geometry.center - ((origin?.x ?? 0) + (origin?.width ?? 0) / 2))).toBeLessThan(
      1,
    );
    expect(geometry.right - geometry.center).toBeGreaterThanOrEqual(
      geometry.radius + geometry.size - 1,
    );
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  });

  test('a row action popover next to a small button keeps its arrow off the corner and on the button centre', async ({
    page,
  }) => {
    await page.goto('/components/table');
    const more = page.locator('table-row-actions-example .tx-table-actions__more').first();
    await more.scrollIntoViewIfNeeded();
    await more.click();
    const pane = page.locator('.tx-popover-pane').last();
    await expect(pane.locator('.tx-popover')).toBeVisible();
    const origin = await more.boundingBox();
    const geometry = await arrowGeometry('.tx-popover__arrow', '.tx-popover')(pane);
    expect(Math.abs(geometry.center - ((origin?.x ?? 0) + (origin?.width ?? 0) / 2))).toBeLessThan(
      1,
    );
    expect(geometry.right - geometry.center).toBeGreaterThanOrEqual(
      geometry.radius + geometry.size - 1,
    );
  });

  test('a tooltip arrow sits clear of the rounded corner in every placement', async ({ page }) => {
    await page.goto('/components/tooltip');
    const placements = [
      'top-start',
      'top',
      'top-end',
      'bottom-start',
      'bottom',
      'bottom-end',
      'left-start',
      'left',
      'left-end',
      'right-start',
      'right',
      'right-end',
    ];
    for (const name of placements) {
      const origin = page
        .locator('tooltip-placements-example')
        .getByRole('button', { name, exact: true });
      await origin.scrollIntoViewIfNeeded();
      await origin.hover();
      const tooltip = page.locator('tx-tooltip');
      await expect(tooltip).toHaveCount(1);
      const fit = await tooltip.evaluate((element) => {
        const arrow = (
          element.querySelector('.tx-tooltip__arrow') as HTMLElement
        ).getBoundingClientRect();
        const body = element.getBoundingClientRect();
        const radius = Math.min(
          parseFloat(getComputedStyle(element).borderTopLeftRadius),
          body.height / 2,
          body.width / 2,
        );
        const side = element.getAttribute('data-side');
        const across = side === 'top' || side === 'bottom';
        const center = across
          ? arrow.left + arrow.width / 2 - body.left
          : arrow.top + arrow.height / 2 - body.top;
        const length = across ? body.width : body.height;
        const half = (across ? arrow.width : arrow.height) / 2;
        return {
          onStraight: center - half >= radius - 0.5 && center + half <= length - radius + 0.5,
          middle: Math.abs(center - length / 2) < 0.5,
        };
      });
      expect(fit.onStraight || fit.middle).toBe(true);
      await page.mouse.move(0, 0);
      await expect(tooltip).toHaveCount(0);
    }
  });
});
