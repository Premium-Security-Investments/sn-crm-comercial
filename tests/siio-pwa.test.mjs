import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { build } from 'esbuild';

// La SIIO instalable (2026-12-03), como SecurityOps y con sus fallas corregidas.
async function loadModule(relativePath) {
  const result = await build({ entryPoints: [new URL(relativePath, import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}
const read = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const { plataformaDe, modoDe } = await loadModule('../src/pwa/instalacion.ts');

test('qué se ofrece: botón si el navegador lo permite, la instrucción de Apple en iPhone y iPad, nada si ya está instalada', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
  assert.equal(plataformaDe({ userAgent: iphone }).apple, true);
  assert.equal(plataformaDe({ userAgent: ipad, maxTouchPoints: 5 }).apple, true, 'iPadOS se presenta como Mac: se reconoce por la pantalla táctil');
  assert.equal(plataformaDe({ userAgent: ipad, maxTouchPoints: 0 }).apple, false, 'un Mac de verdad no es iPad');
  assert.equal(plataformaDe({ userAgent: android }).apple, false);
  assert.equal(modoDe({ apple: false, instalada: false, hayAviso: true }), 'boton');
  assert.equal(modoDe({ apple: true, instalada: false, hayAviso: false }), 'apple');
  assert.equal(modoDe({ apple: true, instalada: true, hayAviso: false }), 'instalada');
  assert.equal(modoDe({ apple: false, instalada: false, hayAviso: false }), 'no_disponible');
});

test('el service worker no guarda datos: solo la aplicación, y nunca atiende /api', () => {
  const config = read('vite.config.ts');
  assert.match(config, /registerType: 'prompt'/, 'una versión nueva no recarga a nadie a media edición');
  assert.ok(config.includes('navigateFallbackDenylist: [/^\\/api\\//'), 'la API nunca recibe la aplicación en su lugar');
  assert.doesNotMatch(config, /runtimeCaching:/, 'ninguna respuesta de la API ni de Supabase se guarda en el equipo');
  assert.match(config, /theme_color: '#001C3C'/);
  assert.match(config, /lang: 'es-CO'/);
});

test('ícono, nombre y metas para iPhone (la falla de SecurityOps: archivos pedidos que no existían)', () => {
  for (const archivo of ['pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'apple-touch-icon.png', 'favicon.ico']) {
    assert.ok(existsSync(new URL(`../public/${archivo}`, import.meta.url)), archivo);
  }
  const html = read('index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon.png"\/>/);
  assert.match(html, /<meta name="theme-color" content="#001C3C"\/>/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="SIIO"\/>/);
});

test('se ofrece en el ingreso y en el menú de perfil; el aviso del navegador se escucha desde el arranque', () => {
  assert.match(read('src/shell/IngresoMarca.tsx'), /<InstalarEnIngreso \/>/);
  assert.match(read('src/shell/UserMenu.tsx'), /<InstalarEnMenu onListo=/);
  const main = read('src/main.tsx');
  assert.ok(main.indexOf('escucharInstalacion();') < main.indexOf('createRoot('), 'antes de montar cualquier pantalla');
  assert.match(main, /<AvisoActualizacion \/>/);
  assert.doesNotMatch(read('src/pwa/instalar.css'), /\.sn-instalar-boton\{[^}]*background:#FFE001/, 'el botón de instalar no es amarillo: el amarillo es «Ingresar»');
});
