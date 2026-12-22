import { test, expect } from '@playwright/test';

const baseURL = process.env.ELSEWHERE_BASE_URL || 'https://jejestudioproton.github.io/Elsewhere/';
const base = new URL(baseURL);
const routes = [
  '/', '/login', '/register', '/forgot-password', '/reset-password',
  '/home', '/explore', '/plan', '/trips', '/travel-center', '/map',
  '/saved', '/profile', '/friends', '/account-settings', '/groq-chat',
  '/privacy-settings', '/community', '/preferences', '/connect',
  '/weather', '/trip/test-e2e/flight-globe', '/trip/test-e2e',
  '/trip/test-e2e/on-trip', '/trip/test-e2e/companion', '/place/test-e2e',
  '/onboarding'
];

const forbiddenAction = /delete|eliminar|borrar|logout|cerrar sesión|sign out|pagar|payment|purchase|comprar|reservar|book now|publicar|publish|send|enviar|confirmar|save|guardar|crear|create|add|añadir|agregar|submit|registrar|register|login|iniciar sesión|password|contraseña/i;
const safeAction = /search|buscar|filter|filtrar|sort|ordenar|open|abrir|menu|menú|close|cerrar|cancel|cancelar|tab|map|mapa|explore|explorar|back|volver|next|siguiente|previous|anterior|show|mostrar|view|ver|more|más|expand|expandir/i;

test('Exploración amplia: todas las rutas principales cargan sin errores de aplicación', async ({ browser }) => {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
  const page = await context.newPage();
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') findings.push('Console: ' + msg.text().slice(0, 180)); });
  page.on('requestfailed', req => {
    const url = req.url();
    if (url.startsWith(base.origin) && !/favicon|\.map($|\?)/i.test(url)) findings.push('Request failed: ' + url + ' — ' + (req.failure()?.errorText || 'unknown'));
  });

  for (const route of routes) {
    const url = new URL(route.replace(/^\//, ''), baseURL.endsWith('/') ? baseURL : baseURL + '/').href;
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(700);
      const snapshot = await page.evaluate(() => ({
        title: document.title,
        text: (document.body?.innerText || '').slice(0, 450),
        bodyLength: document.body?.innerText?.length || 0,
        buttons: document.querySelectorAll('button,[role="button"]').length,
        inputs: document.querySelectorAll('input,textarea,select').length,
        links: document.querySelectorAll('a[href]').length,
        notFound: /page not found|página no encontrada|lugar no encontrado|404 not found/i.test(document.body?.innerText || '')
      }));
      findings.push(JSON.stringify({ route, status: response?.status() ?? 'no response', ...snapshot }));
      // GitHub Pages returns HTTP 404 for deep SPA routes even when 404.html boots React Router successfully.
      // Treat only missing responses and server errors as transport failures; inspect rendered content below.
      if (!response || response.status() >= 500) findings.push('ROUTE_FAILURE ' + route + ' HTTP ' + (response?.status() ?? 'no response'));
      if (route === '/' && response?.status() >= 400) findings.push('ROOT_HTTP_FAILURE HTTP ' + response.status());
      if (snapshot.bodyLength < 35) findings.push('EMPTY_VIEW ' + route + ' — la página tiene muy poco contenido visible');
      if (snapshot.notFound && !['/place/test-e2e'].includes(route)) findings.push('NOT_FOUND_VIEW ' + route);
      if (route === '/') await page.screenshot({ path: 'test-results/elsewhere-homepage.png', fullPage: true }).catch(() => {});
    } catch (e) {
      findings.push('ROUTE_EXCEPTION ' + route + ': ' + e.message.slice(0, 200));
    }
  }

  await context.close();
  const critical = findings.filter(x => x.startsWith('ROUTE_FAILURE') || x.startsWith('ROOT_HTTP_FAILURE') || x.startsWith('ROUTE_EXCEPTION') || x.startsWith('EMPTY_VIEW') || x.startsWith('NOT_FOUND_VIEW'));
  expect(critical.join('\n'), 'Hay rutas que no cargan o muestran contenido vacío/no encontrado:\n' + critical.join('\n')).toBe('');
  expect(jsErrors, 'Errores JavaScript no capturados: ' + jsErrors.join(' | ')).toEqual([]);
  test.info().annotations.push({ type: 'route-audit', description: findings.join('\n') });
});

test('Interacción exploratoria: botones, pestañas, menús y controles de búsqueda', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const issues = [];
  const actions = [];
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));
  await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(1200);

  // Try the public navigation and visible controls, one at a time. Never trigger purchases,
  // account creation, publishing, deleting, or persistent save/create actions on production data.
  for (let pass = 0; pass < 6; pass++) {
    // React Router links are real interactive controls too; include them.
    const candidates = page.locator('button:visible:enabled, [role="button"]:visible, [role="tab"]:visible, summary:visible, a[href]:visible');
    const count = Math.min(await candidates.count().catch(() => 0), 35);
    let clicked = false;
    for (let i = 0; i < count; i++) {
      const el = candidates.nth(i);
      const info = await el.evaluate(node => ({
        text: (node.innerText || node.getAttribute('aria-label') || node.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 90),
        aria: node.getAttribute('aria-label') || '',
        expanded: node.getAttribute('aria-expanded'),
        disabled: node.hasAttribute('disabled'),
        rect: (() => { const r = node.getBoundingClientRect(); return { x:r.x,y:r.y,w:r.width,h:r.height }; })()
      })).catch(() => null);
      if (!info || info.disabled || !info.rect.w || !info.rect.h || !info.text) continue;
      const label = (info.text + ' ' + info.aria).trim();
      if (forbiddenAction.test(label) || !safeAction.test(label)) continue;
      try {
        await el.click({ timeout: 1200 });
        await page.waitForTimeout(250);
        actions.push('Clicked: ' + label);
        clicked = true;
        break;
      } catch {}
    }
    if (!clicked) break;
  }

  // Exercise input behavior with harmless sample values, but do not submit mutation forms.
  const inputs = page.locator('input:visible:not([type="password"]), textarea:visible');
  const inputCount = Math.min(await inputs.count().catch(() => 0), 12);
  for (let i = 0; i < inputCount; i++) {
    const input = inputs.nth(i);
    const meta = await input.evaluate(el => ({
      type: el.getAttribute('type') || 'text',
      placeholder: el.getAttribute('placeholder') || '',
      name: el.getAttribute('name') || '',
      value: el.value || ''
    })).catch(() => null);
    if (!meta || /email|name|destination|place|search|buscar|city|ciudad|location|ubicación|message|mensaje|title|título/i.test(meta.placeholder + ' ' + meta.name)) {
      try {
        await input.fill('Test Elsewhere', { timeout: 1000 });
        actions.push('Filled input: ' + (meta?.placeholder || meta?.name || 'unnamed'));
      } catch {}
    }
  }

  await page.screenshot({ path: 'test-results/elsewhere-interaction.png', fullPage: true }).catch(() => {});
  // A page may intentionally have no safe controls (for example while auth settings
  // are loading). Preserve the evidence in the report instead of masking the cause.
  if (!actions.length) issues.push('No se encontraron controles seguros visibles; revisar carga, autenticación o contenido de la página.');
  expect(jsErrors, 'Errores JavaScript durante interacciones: ' + jsErrors.join(' | ')).toEqual([]);
  test.info().annotations.push({ type: 'interaction-audit', description: actions.join('\n') + (issues.length ? '\n' + issues.join('\n') : '') });
  await context.close();
});

test('Los enlaces internos de React Router funcionan al pulsarlos', async ({ page }) => {
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);
  await page.waitForTimeout(800);
  const origin = new URL(baseURL).origin;
  const links = page.locator('a[href]:visible');
  const count = Math.min(await links.count(), 30);
  const checked = [];
  const failures = [];
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    const href = await link.getAttribute('href').catch(() => null);
    const label = (await link.innerText().catch(() => '')).trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!href || href.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(href)) continue;
    const target = new URL(href, page.url());
    if (target.origin !== origin) continue;
    if (/logout|delete|remove|publish|post|save|create|payment|book|reserv|send|submit|eliminar|borrar|publicar|guardar|crear|pagar|reservar|enviar/i.test(label + ' ' + href)) continue;
    try {
      await link.click({ timeout: 1500 });
      await page.waitForTimeout(250);
      const state = await page.evaluate(() => ({
        title: document.title,
        body: (document.body?.innerText || '').slice(0, 250),
        url: location.href
      }));
      if (/page not found|página no encontrada|error 404/i.test(state.body)) failures.push(label + ' -> ' + href + ' mostró página no encontrada');
      else checked.push(label || href);
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 5000 }).catch(async () => page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 10000 }));
      await page.waitForTimeout(150);
    } catch (e) {
      failures.push((label || href) + ': ' + e.message.slice(0, 140));
      await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
    }
  }
  test.info().annotations.push({ type: 'link-audit', description: 'Enlaces pulsados: ' + checked.join(', ') + '\nProblemas: ' + failures.join('\n') });
  expect(failures, 'Fallos al pulsar enlaces internos:\n' + failures.join('\n')).toEqual([]);
  expect(checked.length, 'No se pudo comprobar ningún enlace interno visible').toBeGreaterThan(0);
});

test('Diseño móvil sin desbordamiento horizontal en pantallas principales', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ['/', '/explore', '/community', '/trips', '/plan', '/profile', '/saved']) {
    await page.goto(new URL(route.replace(/^\//, ''), baseURL.endsWith('/') ? baseURL : baseURL + '/').href, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(300);
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
    expect(dimensions.page, 'Desbordamiento horizontal en ' + route + ': ' + JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.viewport + 1);
  }
});


test('Prueba segura de navegación e interacciones en páginas clave', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const jsErrors = [];
  const visited = [];
  page.on('pageerror', error => jsErrors.push(error.message));
  const keyRoutes = ['/explore', '/plan', '/trips', '/map', '/community', '/profile'];

  for (const route of keyRoutes) {
    const url = new URL(route.replace(/^\\//, ''), baseURL.endsWith('/') ? baseURL : baseURL + '/').href;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(500);
    const bodyText = await page.locator('body').innerText().catch(() => '');
    expect(bodyText.length, 'La ruta ' + route + ' no muestra contenido visible').toBeGreaterThan(20);
    visited.push(route);

    // Solo se pulsan controles de navegación/visualización. Nunca se envían
    // formularios ni se crean, guardan, publican, eliminan o compran datos.
    const controls = page.locator('button:visible:enabled, [role="tab"]:visible, summary:visible');
    const count = Math.min(await controls.count().catch(() => 0), 30);
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      const label = await control.evaluate(el =>
        (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\\s+/g, ' ')
      ).catch(() => '');
      if (!label || forbiddenAction.test(label) || !safeAction.test(label)) continue;
      try {
        await control.click({ timeout: 1000 });
        await page.waitForTimeout(200);
        break;
      } catch {}
    }
  }

  expect(visited, 'No se recorrieron todas las páginas clave').toEqual(keyRoutes);
  expect(jsErrors, 'Errores JavaScript durante navegación: ' + jsErrors.join(' | ')).toEqual([]);
  test.info().annotations.push({
    type: 'safe-navigation-audit',
    description: 'Páginas recorridas en móvil: ' + visited.join(', ') + '. Sin formularios enviados ni cambios persistentes.'
  });
  await context.close();
});
