import assert from 'node:assert/strict';

async function buttonCheck(page) {
  const first = selector => page.locator(selector).first();
  assert.ok(await page.locator('#button .ui-button').evaluateAll(buttons =>
    buttons.every(b => b.offsetHeight === 40)));
  const buttonSection = page.locator('#button');
  const actions = buttonSection.locator('.ui-button');
  const sizePicker = buttonSection.getByRole('combobox',{name:'Button face height'});
  const buttonFinish = buttonSection.getByRole('switch',{name:'Liquid glass'});
  assert.equal(await actions.count(),88);
  const links = actions.and(page.locator('.link:is([data-look=active],[aria-expanded=true])'));
  assert.equal(await links.count(),2);
  assert.ok(await links.evaluateAll(nodes => nodes.every(node => {
    const css = getComputedStyle(node);
    return css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.borderColor === 'rgba(0, 0, 0, 0)' &&
      css.textDecorationThickness === (node.dataset.look === 'active' ? '3px' : '2px');
  })));
  assert.equal(await buttonSection.locator('.button-heading a[href*="#state-"]').count(),12);
  const pin = buttonSection.locator('#button-toggle button').first();
  await pin.click();
  const dimensions = () => actions.evaluateAll(buttons => buttons.map(b => [b.offsetWidth,b.offsetHeight]));
  for (const [size,height] of [['standard',48],['short',44],['compact',40]]) {
    await sizePicker.selectOption(size);
    const plain = await dimensions();
    assert.ok(plain.every(([,h]) => h === height));
    await buttonFinish.check();
    assert.deepEqual(await dimensions(),plain);
    assert.equal(await pin.getAttribute('aria-pressed'),'true');
    assert.ok(await buttonSection.locator('.with-icon').evaluateAll(items =>
      items.every(item => getComputedStyle(item).boxShadow !== 'none')));
    await buttonFinish.uncheck();
  }
  const details = buttonSection.locator('#button-disclosure button').first();
  await details.press('Space');
  assert.equal(await details.getAttribute('aria-expanded'),'true');
  assert.ok(await details.evaluate(b => document.getElementById(b.getAttribute('aria-controls')).checkVisibility()));
  await sizePicker.selectOption('standard');
  await buttonFinish.check();
  await buttonSection.locator('.restore-one').click();
  assert.equal(await sizePicker.inputValue(),'compact');
  assert.ok(!await buttonFinish.isChecked());
  assert.equal(await pin.getAttribute('aria-pressed'),'false');
  // The strips just outside the painted face still belong to the button.
  for (const selector of ['#button .primary','#button .icon-only']) {
    assert.ok(await first(selector).evaluate(button => {
      button.scrollIntoView({block:'center'});
      const r = button.getBoundingClientRect();
      return [r.top-3,r.bottom+3].every(y =>
        document.elementFromPoint(r.left+r.width/2,y)?.closest('button') === button);
    }));
  }
}

async function linkCheck(page) {
  const variants = await page.locator('#link .variant').all();
  assert.equal(variants.length,3);
  for (const group of variants) {
    const links = group.locator('.ui-link');
    await links.first().press('Tab');
    for (const link of [links.nth(1),links.nth(2)]) {
      assert.ok(await link.evaluate(node => {
        const s = getComputedStyle(node);
        return s.outlineStyle === 'none' && s.textDecorationThickness === '3px' &&
          s.textDecorationColor !== s.color;
      }));
    }
  }
}

function checkGeometry(labels) {
  return labels.length > 0 && labels.every(label => {
    const mark = label.querySelector('input'), text = label.querySelector('span');
    return mark.offsetWidth === 24 && mark.offsetHeight === 24 && label.offsetHeight === 48 &&
      text.getBoundingClientRect().left - label.getBoundingClientRect().left === 36;
  });
}

async function checkboxCheck(page) {
  const labels = page.locator('#checkbox .example .ui-check');
  assert.equal(await labels.count(),9);
  assert.ok(await labels.evaluateAll(checkGeometry));
  assert.ok(await page.locator('#checkbox input:indeterminate').first().evaluate(box =>
    getComputedStyle(box,'::after').height === '2px'));
}

async function radioCheck(page) {
  const labels = page.locator('#radio .example .ui-check');
  assert.equal(await labels.count(),11);
  assert.ok(await labels.evaluateAll(checkGeometry));
  assert.ok(await page.locator('#radio input:not(:checked)').evaluateAll(radios =>
    radios.length === 7 && radios.every(r => getComputedStyle(r,'::after').content === 'none')));
}

async function switchCheck(page) {
  assert.ok(await page.locator('#switch .example input').evaluateAll(inputs => inputs.length === 7 && inputs.every(input =>
    input.matches(".ui-switch > .ui-switch__input[role=switch]") &&
    input.offsetWidth === 50 && input.offsetHeight === 30 && input.parentElement.offsetHeight === 48)));
}

async function segmentedCheck(page) {
  const first = selector => page.locator(selector).first();
  const groups = page.locator('#segmented-control .ui-segmented');
  await first('#segmented-control .ui-segmented button:nth-child(2)').click();
  assert.equal(await first('#segmented-control [aria-pressed=true]').textContent(),'Week');
  const icons = first('#segmented-control [data-variant=icons]');
  await icons.getByRole('button',{name:'Keyboard'}).click();
  assert.equal(await icons.locator('[aria-pressed=true]').getAttribute('aria-label'),'Keyboard');
  const radios = page.locator('#segmented-control-radio-group .example[aria-label=Disabled]');
  await radios.locator(':checked').press('ArrowRight');
  assert.equal(await radios.locator(':checked:focus').inputValue(),'Month');
  assert.equal(await radios.locator('.ui-segmented').evaluate(row => getComputedStyle(row).outlineStyle),'solid');
  const finish = page.locator('#segmented-control .sample-finish input');
  const sizes = () => groups.evaluateAll(rows => rows.map(row => [row.offsetWidth,row.offsetHeight]));
  const plain = await sizes();
  await finish.check();
  assert.deepEqual(await sizes(),plain);
  assert.ok(await groups.evaluateAll(rows => rows.every(row => getComputedStyle(row).boxShadow !== 'none')));
  assert.equal(await radios.locator(':checked').inputValue(),'Month');
  assert.equal(await icons.locator('[aria-pressed=true]').getAttribute('aria-label'),'Keyboard');
  await page.click('#segmented-control .restore-one');
  assert.ok(!await finish.isChecked());
  assert.equal(await radios.locator(':checked').inputValue(),'Day');
}

async function tabsCheck(page) {
  const variants = await page.locator('#tabs .variant').all();
  assert.equal(variants.length,3);
  for (const variant of variants) {
    const example = variant.locator('.example').first();
    const selected = example.locator('[aria-selected=true]');
    await selected.press('ArrowRight');
    assert.equal(await selected.textContent(),'Notes');
    assert.equal(await example.locator('[role=tabpanel]:visible').textContent(),'5 notes');
    assert.ok(await selected.evaluate(tab => {
      const track = tab.parentElement.dataset.variant === 'track';
      return tab.matches(':focus-visible') && getComputedStyle(track ? tab.parentElement : tab).outlineWidth === '3px' &&
        getComputedStyle(track ? tab : tab.parentElement).outlineStyle === 'none';
    }));
    const disabled = variant.locator('.example[aria-label=Disabled] [aria-selected=true]');
    await disabled.press('ArrowRight');
    assert.equal(await disabled.textContent(),'Links');
    await disabled.press('Home');
    assert.equal(await disabled.textContent(),'Files');
  }
}

async function selectCheck(page) {
  const first = selector => page.locator(selector).first();
  const selects = page.locator('#select select');
  assert.equal(await selects.count(),20);
  assert.ok(await selects.evaluateAll(items => items.every(el =>
    el.matches('.ui-select > .ui-select__input') && el.offsetHeight === 48 &&
    getComputedStyle(el.parentElement,'::after').pointerEvents === 'none')));
  const values = page.locator('#select .variant').nth(1);
  assert.equal(await values.locator('optgroup').count(),2);
  assert.equal(await values.locator('option[disabled]').count(),2);
  assert.equal(await values.locator('select:required').inputValue(),'');
  assert.equal(await values.locator('[dir=rtl] select').evaluate(el => getComputedStyle(el).direction),'rtl');
  assert.equal(await selects.first().evaluate(el => getComputedStyle(el).boxShadow),'none');
  const select = first('#select select');
  await select.click();
  const caret = open => page.waitForFunction(expected => {
    const field = document.querySelector('#select select');
    const matrix = new DOMMatrix(getComputedStyle(field.parentElement,'::after').transform);
    return field.matches(':open') === expected && matrix.a === (expected ? -1 : 1) && matrix.f === -15;
  }, open);
  await caret(true);
  // Headless Chromium routes Escape to the page instead of the OS popup.
  await select.blur();
  await caret(false);
  await select.focus();
  await caret(false);
  await select.press('Alt+ArrowDown');
  await caret(true);
  await select.blur();
  await caret(false);
  await select.selectOption('List');
}

async function inputCheck(page) {
  const variants = ['Plain','Prefix','Suffix','Prefix and suffix','Inline label','Icon as label',
    'Inline label and unit','Icon and unit','Clear action'];
  const groups = await page.locator('#input .variant:not(#input-copy)').all();
  assert.equal(groups.length,7);
  for (const group of groups) {
    assert.deepEqual(await group.locator('.state-name').allTextContents(),variants);
    assert.ok(await group.locator('input').evaluateAll(fields => fields.length === 9 &&
      fields.every(field => field.offsetHeight === 48 && field.getAttribute('aria-label'))));
  }
  assert.equal(await page.locator('#input-read-only input[readonly]').count(),9);
  assert.equal(await page.locator('#input-disabled input:disabled').count(),9);
  for (const selector of ['#input-copy input','#text-area-copy textarea']) {
    const copies = page.locator(selector);
    assert.equal(await copies.count(),4);
    assert.ok(await copies.evaluateAll(fields => fields.every(field => field.readOnly)));
    await copies.first().focus();
    assert.ok(await copies.first().evaluate(f => f.selectionStart === 0 && f.selectionEnd === f.value.length));
  }
  const price = page.getByRole('textbox',{ name:'Monthly rate in dollars' }).first();
  await price.fill('19.50');
  assert.equal(await price.inputValue(),'19.50');
  await page.locator('#input-filled .ui-entry__icon').first().click();
  assert.ok(await page.locator('#input-filled input[aria-label=Link]').evaluate(n => n === document.activeElement));
  const clear = page.locator('#input-filled .ui-entry__clear');
  await clear.click();
  assert.equal(await page.locator('#input-filled input:focus').inputValue(),'');
  assert.ok(await clear.isHidden());
  await page.locator('#input-filled input:focus').fill('Notes');
  assert.ok(await clear.isVisible());
  await page.locator('.input-states a[href="#input-invalid"]').click();
  assert.equal(await page.locator('#input-invalid .ui-error:visible').count(),9);
  for (const field of await page.locator('#input-invalid input').all()) await field.fill('1');
  assert.equal(await page.locator('#input input[aria-invalid=true],#input .ui-error:visible').count(),0);
  await page.click('#input .restore-one');
  assert.equal(await price.inputValue(),'12.00');
  assert.equal(await page.locator('#input input[aria-invalid=true]').count(),9);
}

async function stepperCheck(page) {
  const first = selector => page.locator(selector).first();
  // Move back a row while the preceding row is behind the sticky header.
  // Column counts depend on the viewport and the selected example width.
  const angleButtons = page.locator('#stepper-angle button:enabled');
  const previous = await angleButtons.evaluateAll(buttons => {
    const top = buttons[0].getBoundingClientRect().top;
    const next = buttons.findIndex(b => b.getBoundingClientRect().top > top + 1);
    buttons[next].focus({preventScroll:true});
    window.scrollBy(0,buttons[next-1].getBoundingClientRect().top - 10);
    return next - 1;
  });
  await page.keyboard.press('Shift+Tab');
  assert.ok(await angleButtons.nth(previous).evaluate(b =>
    b === document.activeElement && b.getBoundingClientRect().top >= document.querySelector('.mast').getBoundingClientRect().bottom + 3));
  await first('#stepper [aria-label=Increase]').click();
  assert.equal(await first('#stepper output').textContent(),'4 copies');
  for (const [id,reading] of [['angle','16°'],['time','2.25 s'],['percentage','60%'],['inline-percentage','60%']]) {
    const example = first('#stepper-' + id + ' .example');
    await example.locator('button').last().press('Space');
    assert.equal(await example.locator('output').textContent(),reading);
  }
}

async function tableCheck(page, touch) {
  const tables = page.locator('#table .ui-table[data-variant=sortable]');
  assert.ok(await tables.evaluateAll(items => {
    const list = getComputedStyle(document.querySelector('#list .ui-list'));
    const widths = [...items[0].rows[0].cells].map(cell => cell.offsetWidth);
    return items.every(table => getComputedStyle(table).fontSize === list.fontSize &&
      getComputedStyle(table.querySelector('.ui-table__sort')).paddingInlineStart === list.paddingInlineStart &&
      getComputedStyle(table.rows[1].cells[0]).paddingInlineStart === list.paddingInlineStart &&
      [...table.rows].every(row => row.offsetHeight === 48) &&
      [...table.rows[0].cells].every((cell,i) => Math.abs(cell.offsetWidth - widths[i]) <= 1));
  }));
  const sort = tables.first().locator('button'), empty = tables.last().locator('button');
  assert.ok(await tables.locator('button').evaluateAll(buttons => buttons.every(b =>
    b.offsetWidth === b.parentElement.offsetWidth && b.offsetHeight === b.parentElement.offsetHeight &&
    getComputedStyle(b).borderRadius === '0px')));
  const edge = { position:{x:3,y:5} };
  const background = button => button.evaluate(b => getComputedStyle(b).backgroundColor);
  const rest = await background(sort);
  assert.ok(await empty.isDisabled());
  if (!touch) {
    await empty.hover(edge);
    assert.equal(await background(empty),rest);
    await sort.hover(edge);
    assert.notEqual(await background(sort),rest);
  }
  if (touch) await sort.tap(edge);
  else await sort.click(edge);
  assert.equal(await tables.first().locator('tbody th').first().textContent(),'Ideas');
  assert.equal(await tables.first().locator('[aria-sort]').getAttribute('aria-sort'),'descending');
  await sort.press('Enter');
  assert.equal(await tables.first().locator('tbody th').first().textContent(),'Archive');
}

async function dialCheck(page) {
  const first = selector => page.locator(selector).first();
  await first('#dial [role=slider]').press('End');
  assert.equal(await first('#dial [role=slider]').getAttribute('aria-valuenow'),'90');
}

async function menuCheck(page, touch) {
  const first = selector => page.locator(selector).first();
  const trigger = first('#menu [aria-haspopup=menu]');
  const geometry = () => trigger.evaluate(b =>
    [b.offsetWidth,b.lastElementChild.getBoundingClientRect().left-b.getBoundingClientRect().left]);
  const triggerSize = await geometry();
  await trigger.click();
  const menuCaret = angle => page.waitForFunction(value =>
    getComputedStyle(document.querySelector('#menu [aria-haspopup=menu] svg')).transform === value,angle);
  await menuCaret('matrix(-1, 0, 0, -1, 0, 0)');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await first('#menu [aria-haspopup=menu]').textContent(),'Date');
  await menuCaret('none');
  assert.deepEqual(await geometry(),triggerSize);
  await trigger.press('ArrowUp');
  await page.keyboard.press('Enter');
  assert.equal(await trigger.textContent(),'Size');
  await menuCaret('none');
  assert.deepEqual(await geometry(),triggerSize);
  const multi = page.locator('#menu-multiple-choice .example').first();
  const date = multi.getByRole('menuitemcheckbox',{name:'Date'});
  if (touch) await date.tap(); else await date.click();
  assert.equal(await multi.locator('[aria-checked=true]').count(),2);
  await date.press('Escape');
  assert.ok(await multi.locator('[role=menu]').isHidden());
  assert.ok(await multi.locator('.ui-menu__trigger:focus').count());
  const menuActions = page.locator('#menu-actions .example').first();
  const zoom = menuActions.locator('.ui-menu__trigger');
  await zoom.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await menuActions.locator('output').textContent(),'125%');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await menuActions.locator('output').textContent(),'100%');
  assert.ok(await menuActions.locator('[role=menu]').isHidden());
  const minimum = page.locator('#menu-actions .example[aria-label="Item disabled"]');
  assert.equal(await minimum.locator('output').textContent(),'25%');
  assert.ok(await minimum.getByRole('menuitem',{name:'Zoom out'}).isDisabled());
  await minimum.getByRole('menuitem',{name:'Zoom in'}).click();
  assert.equal(await minimum.locator('output').textContent(),'50%');
  assert.ok(await minimum.getByRole('menuitem',{name:'Zoom out'}).isEnabled());
  const skip = page.locator('#menu-single-choice .example[aria-label="Item disabled"]');
  await skip.locator('[role=menuitemradio]').first().press('ArrowDown');
  assert.equal(await skip.locator('button:focus').textContent(),'Size');
  await page.keyboard.press('Escape');
}

async function dialogCheck(page, touch) {
  const first = selector => page.locator(selector).first();
  const actionGap = node => node.lastElementChild.getBoundingClientRect().top -
    node.querySelector('p').getBoundingClientRect().bottom;
  if (!touch) await page.click('#phone-width');
  await first('#dialog [aria-haspopup=dialog]').click();
  await page.locator('dialog:modal').waitFor();
  assert.equal(await page.locator('dialog:modal').evaluate(actionGap),12);
  assert.equal(await page.locator('dialog:modal').evaluate(n => n.offsetWidth),touch ? page.viewportSize().width - 40 : 350);
  await page.keyboard.press('Escape');
  await page.locator('dialog:modal').waitFor({state:'detached'});
  if (!touch) await page.click('#full-width');
}

export const checks = {
  button: buttonCheck,
  link: linkCheck,
  checkbox: checkboxCheck,
  radio: radioCheck,
  switch: switchCheck,
  segmented: segmentedCheck,
  tabs: tabsCheck,
  select: selectCheck,
  input: inputCheck,
  stepper: stepperCheck,
  table: tableCheck,
  dial: dialCheck,
  menu: menuCheck,
  dialog: dialogCheck
};
