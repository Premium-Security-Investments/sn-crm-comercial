import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      // La SIIO instalable (Juan, 2026-12-03: «quiero aplicar esto a SIIO», como SecurityOps). Se instala como aplicación
      // con su ícono y abre a pantalla completa. Lo mismo que SecurityOps, con sus lecciones:
      // - 'prompt' y no 'autoUpdate': una versión nueva no recarga la sesión a media edición; AvisoActualizacion la ofrece.
      // - En el equipo se guarda solo la aplicación (HTML, JS, CSS, íconos y fuentes). NINGUNA respuesta de /api ni de
      //   Supabase: los datos de la SIIO son sensibles y siempre van por red.
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'marca/logo-sn.png', 'marca/logo-50-negativo.png'],
        manifest: {
          id: '/',
          name: 'SIIO · Seguridad Nacional',
          short_name: 'SIIO',
          description: 'Sistema Interno de Inteligencia Operativa de Seguridad Nacional: Torre de Control, clientes, licitaciones, estudios y programación.',
          lang: 'es-CO',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          // La SIIO se usa en escritorio y en el celular: sin orientación fija (SecurityOps la fija en vertical).
          theme_color: '#001C3C',
          background_color: '#001C3C',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff,woff2}'],
          // El PDF del logo y otros pesados no son de la aplicación.
          globIgnores: ['**/*.pdf'],
          maximumFileSizeToCacheInBytes: 6_000_000,
          cleanupOutdatedCaches: true,
          // Toda navegación se sirve con el index.html precacheado (la SIIO navega con #/, así que solo entra la raíz).
          navigateFallback: 'index.html',
          // Nunca para la API ni para los archivos sueltos de la raíz (sw.js, manifest.webmanifest, íconos).
          navigateFallbackDenylist: [/^\/api\//, /^\/[^/?]+\.[^/?]+$/],
          // Sin caché en tiempo de ejecución: lo que no está precacheado va por red, como si no hubiera service worker.
        },
      }),
    ],
    define: {
      'import.meta.env.NEXT_PUBLIC_SUPABASE_URL': JSON.stringify(env.NEXT_PUBLIC_SUPABASE_URL),
      'import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': JSON.stringify(env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    },
    server: {
      proxy: {
        '/api': 'http://localhost:4173'
      }
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor', test: /[\\/]node_modules[\\/]/, priority: 0 },
              { name: 'tenders', test: /[\\/]src[\\/]tenders[\\/]/, priority: 1 },
              { name: 'siio', test: /[\\/]src[\\/]siio[\\/]/, priority: 1 },
              { name: 'vigia', test: /[\\/]src[\\/]vigia[\\/]/, priority: 1 },
            ],
          },
        },
      },
    },
  };
});
