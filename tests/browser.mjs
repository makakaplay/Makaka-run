import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const executablePath = process.env.CHROMIUM_PATH || (existsSync(chrome) ? chrome : undefined);
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const base = process.env.GAME_URL || 'http://127.0.0.1:4173/';
await mkdir('test-results', { recursive: true });
const errors = [];
const attach = page => {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
};
const action = (page, id) => page.locator('button[data-action="' + id + '"]');
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  attach(page);
  await page.goto(base);
  await action(page, 'play').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const installedFiles = await page.evaluate(async () => {
    const manifest = await fetch(document.querySelector('link[rel=manifest]').href).then(response => response.json());
    const available = await Promise.all(manifest.icons.map(icon => fetch(icon.src).then(response => response.ok)));
    return { display: manifest.display, name: manifest.name, available };
  });
  assert.deepEqual(installedFiles,{ display:'standalone', name:'MAKAKA RUN', available:[true,true,true] });
  await page.screenshot({ path: 'test-results/desktop.png' });

  await action(page, 'modes').click();
  assert.equal(await page.locator('.choice').count(), 6);
  await action(page, 'mode:relax').click();
  await action(page, 'play').click();
  await page.waitForFunction(() => parseInt(document.querySelector('#run-score').textContent) > 2);
  for (const key of ['ArrowLeft','ArrowUp','KeyD','KeyS']) await page.keyboard.press(key);
  await page.screenshot({ path: 'test-results/run.png' });
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: 'Пауза' }).waitFor();
  const at = await page.locator('#run-score').textContent();
  await page.waitForTimeout(240);
  assert.equal(await page.locator('#run-score').textContent(), at);
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await page.waitForFunction(previous => document.querySelector('#run-score').textContent !== previous, at);
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{ configurable:true, value:true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('heading', { name: 'Пауза' }).waitFor();
  await page.evaluate(() => {
    Reflect.deleteProperty(document,'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('button',{name:'В меню',exact:true}).click();

  await action(page, 'skins').click();
  await action(page, 'skin-next').click();
  await page.getByRole('heading', { name: 'Explorer' }).waitFor();
  await page.mouse.move(1050, 400);
  await page.mouse.down();
  await page.mouse.move(970, 410, { steps: 8 });
  await page.mouse.up();
  await action(page, 'close').click();

  await action(page, 'settings').click();
  await page.locator('select[data-setting="quality"]').selectOption('low');
  const downloadPromise = page.waitForEvent('download');
  await action(page, 'export').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^makaka-run.*\.json$/);
  const incoming = JSON.stringify({ version: 1, bananas: 1000, xp: 4000 });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#save-file').setInputFiles({ name: 'profile.json', mimeType: 'application/json', buffer: Buffer.from(incoming) });
  await page.getByText('Профиль импортирован').waitFor();
  await action(page, 'close').click();
  await action(page, 'skins').click();
  await action(page, 'skin-next').click();
  await action(page, 'skin-buy').click();
  await page.getByText('Образ выбран').waitFor();
  await action(page, 'close').click();
  await action(page, 'upgrades').click();
  await action(page, 'upgrade:magnet').click();
  await action(page, 'close').click();

  for (const world of ['city','frost','egypt','neon','volcano','jungle']) {
    await page.locator('nav button[data-action=worlds]').click();
    await action(page, 'world:' + world).click();
    await page.locator('.location').getByText(world.toUpperCase(), { exact: true }).waitFor();
  }
  await action(page, 'modes').click();
  await action(page, 'mode:hardcore').click();
  await action(page, 'play').click();
  await page.locator('#app.ending').waitFor({timeout:40000});
  assert.equal(await page.getByRole('heading', { name: 'Итоги забега' }).count(), 0);
  await page.getByRole('heading', { name: 'Итоги забега' }).waitFor({timeout:42000});
  await page.getByRole('button',{name:'В меню',exact:true}).click();
  await action(page, 'stats').click();
  assert.match(await page.locator('.panel-stats').textContent(), /Хардкор1 заб/);
  await action(page, 'close').click();
  let save = await page.evaluate(() => JSON.parse(localStorage.getItem('makaka-run:profile')));
  assert.equal(save.skin, 'explorer');
  assert.equal(save.upgrades.magnet, 1);
  assert.ok(save.records.hardcore > 0);

  await context.setOffline(true);
  await page.reload();
  await action(page,'play').waitFor();
  await action(page,'play').click();
  await page.waitForFunction(() => parseInt(document.querySelector('#run-score').textContent) > 2);
  await context.close();

  const sizes = [
    ['phone-portrait',390,844],['phone-landscape',844,390],
    ['tablet-portrait',820,1180],['tablet-landscape',1180,820],['tablet-split',480,820],
  ];
  for (const [name,width,height] of sizes) {
    {
      const touch = await browser.newContext({ viewport:{width,height}, hasTouch:true, isMobile:true, deviceScaleFactor:1 });
      const mobile = await touch.newPage();
      attach(mobile);
      await mobile.goto(base);
      await action(mobile,'play').waitFor();
      await mobile.evaluate(() => document.fonts.ready);
      assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await mobile.evaluate(() => document.documentElement.scrollHeight), height);
      const launch = await action(mobile,'play').boundingBox();
      assert.ok(launch.y >= 0 && launch.y + launch.height <= height);
      await mobile.screenshot({path:'test-results/'+name+'.png'});
      if(name==='phone-portrait'){
        await action(mobile,'modes').tap();
        await action(mobile,'mode:relax').tap();
        await action(mobile,'play').tap();
        const session=await touch.newCDPSession(mobile);
        for (const [dx,dy] of [[90,0],[0,-85],[-90,0],[0,85]]) {
          const x=175,y=495;
          await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
        assert.equal(await mobile.evaluate(() => window.scrollY),0);
        assert.equal(await mobile.evaluate(() => window.visualViewport.scale),1);
        await action(mobile,'pause').tap();
        await mobile.getByRole('heading',{name:'Пауза'}).waitFor();
      }
      await touch.close();
    }
    console.log(name, width, height);
  }
  assert.deepEqual(errors, []);
  console.log(' Chromium: desktop, five touch layouts, gameplay, shopping, save transfer and offline reload passed.');
} finally {
  await browser.close();
}

