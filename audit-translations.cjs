const { chromium } = require('playwright');

// --- CONFIGURACIÓN ---
const BASE_URL = 'https://github.io';
// Lista todas las rutas/pantallas de tu app
const ROUTES = ['/', '/about', '/contact', '/settings']; 
// Textos que sabes que NO deben traducirse (nombres de marca, emails, números, etc.)
const IGNORE_LIST = ['GitHub', 'MiMarca', 'contacto@ejemplo.com'];

async function extractTexts(page) {
  // Extrae todos los textos visibles de la página eliminando espacios extra
  return await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    let node;
    const texts = new Set();
    while (node = walker.nextNode()) {
      const parent = node.parentElement;
      // Ignorar scripts, estilos o elementos ocultos
      if (parent && ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) continue;
      if (parent && parent.offsetParent === null) continue; 
      
      const text = node.nodeValue.trim();
      // Ignorar cadenas vacías o solo números/símbolos
      if (text.length > 1 && /[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(text)) {
        texts.add(text);
      }
    }
    return Array.from(texts);
  });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const report = {};

  for (const route of ROUTES) {
    const url = `${BASE_URL}${route}`;
    console.log(`Analizando: ${url}...`);

    // 1. Cargar en idioma base (ej. Español)
    await page.goto(url, { waitUntil: 'networkidle' });
    const baseTexts = await extractTexts(page);

    // 2. Cambiar al idioma destino (ej. Inglés)
    // OPCIÓN A: Si el idioma cambia haciendo clic en un botón de tu web
    // await page.click('#boton-idioma-en'); 
    
    // OPCIÓN B: Si el idioma va por parámetro en la URL (ej. ?lang=en)
    await page.goto(`${url}?lang=en`, { waitUntil: 'networkidle' });
    
    // Esperar un poco por si las traducciones cargan de forma asíncrona
    await page.waitForTimeout(1000); 
    const targetTexts = await extractTexts(page);

    // 3. Comparar y encontrar textos idénticos
    const untranslated = baseTexts.filter(text => 
      targetTexts.includes(text) && !IGNORE_LIST.includes(text)
    );

    if (untranslated.length > 0) {
      report[route] = untranslated;
    }
  }

  console.log('\n--- REPORTE DE TEXTOS SIN TRADUCIR ---');
  console.log(JSON.stringify(report, null, 2));

  await browser.close();
})();
