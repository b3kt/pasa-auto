// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app/wrappers'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { loadEnv } from 'vite';

// Print templates are template literals with embedded JS (`${data.x}`, IIFEs). Importing one with
// `?compiled` turns it into a render function at build time. Evaluating the raw text at runtime
// needs `new Function`, which the production CSP (script-src 'self', no 'unsafe-eval') blocks.
const compiledTemplatePlugin = () => ({
  name: 'compiled-template',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('.template?compiled')) return null
    const file = id.slice(0, id.indexOf('?'))
    this.addWatchFile(file)
    return `const escapeHtml = (value) => {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
export default (data, formatCurrency, formatNumber) => \`${readFileSync(file, 'utf8')}\``
  }
})

export default defineConfig((ctx) => {
  return {
    // https://v2.quasar.dev/quasar-cli-vite/prefetch-feature
    // preFetch: true,

    // app boot file (/src/boot)
    // --> boot files are part of "main.js"
    // https://v2.quasar.dev/quasar-cli-vite/boot-files
    boot: [
      'theme',
      'stores',
      'i18n',
      'axios',
      'auth',
      'offline',
      'pwa'
    ],

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#css
    css: [
      'app.scss'
    ],

    // https://github.com/quasarframework/quasar/tree/dev/extras
    extras: [
      // 'ionicons-v4',
      // 'mdi-v7',
      // 'fontawesome-v6',
      // 'eva-icons',
      // 'themify',
      // 'line-awesome',
      // 'roboto-font-latin-ext', // this or either 'roboto-font', NEVER both!

      'roboto-font', // optional, you are not bound to it
      'material-icons', // optional, you are not bound to it
      'mdi-v7'
    ],

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#build
    build: {
      target: {
        browser: ['es2022', 'firefox115', 'chrome115', 'safari14'],
        node: 'node20'
      },

      vueRouterMode: 'hash', // available values: 'hash', 'history'
      vueRouterBase: '/',
      // vueDevtools,
      // vueOptionsAPI: false,

      // rebuildCache: true, // rebuilds Vite/linter/etc cache on startup

      publicPath: '/',
      // analyze: true,
      // env: {},
      // rawDefine: {}
      // ignorePublicFolder: true,
      // minify: false,
      // polyfillModulePreload: true,
      // distDir
      gzip: true,

      extendViteConf(viteConf) {
        viteConf.plugins = [...(viteConf.plugins || []), compiledTemplatePlugin()]

        // Workaround for crypto.hash issue in Node 24
        if (typeof viteConf.define === 'undefined') {
          viteConf.server = {
            port: 80,
            allowedHosts: [
              '.trycloudflare.com']
          }
          viteConf.define = {
            __API_URL__: JSON.stringify(".trycloudflare.com")
          }
        }

        // Add browser caching headers for static assets
        viteConf.build = {
          ...viteConf.build,
          rollupOptions: {
            output: {
              // Add hash to filenames for better caching
              entryFileNames: 'assets/[name].[hash].js',
              chunkFileNames: 'assets/[name].[hash].js',
              assetFileNames: 'assets/[name].[hash].[ext]'
            }
          }
        }
      },
      // viteVuePluginOptions: {},

      vitePlugins: [
        ['@intlify/unplugin-vue-i18n/vite', {
          // if you want to use Vue I18n Legacy API, you need to set `compositionOnly: false`
          // compositionOnly: false,

          // if you want to use named tokens in your Vue I18n messages, such as 'Hello {name}',
          // you need to set `runtimeOnly: false`
          // runtimeOnly: false,

          ssr: ctx.modeName === 'ssr',

          // you need to set i18n resource including paths !
          include: [fileURLToPath(new URL('./src/i18n', import.meta.url))]
        }],

        // Only enable ESLint checker in dev mode, not during build
        ...(ctx.dev ? [
          ['vite-plugin-checker', {
            eslint: {
              lintCommand: 'eslint -c ./eslint.config.js "./src*/**/*.{js,mjs,cjs,vue}"',
              useFlatConfig: true
            }
          }, { server: false }]
        ] : [])
      ]
    },

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#devserver
    devServer: {
      // Listen on all interfaces so other devices on the LAN can reach it (Quarkus itself binds
      // 0.0.0.0 via quarkus.http.host; Quinoa still connects to this server over localhost)
      host: '0.0.0.0',
      port: 5173,
      // https: true,
      open: false, // opens browser window automatically

      // The customer portal (src/main/appui) runs on its own dev server (5174); proxy /app so the
      // whole dev flow is reachable through the single Quarkus origin (http://localhost:8080/app/),
      // matching how the built bundle is served from dist/pwa/app in production. Both dev servers
      // are started together by scripts/dev-all.mjs (see quarkus.quinoa.package-manager-command.dev).
      proxy: {
        '/app': {
          target: 'http://localhost:5174',
          ws: true,
          changeOrigin: true
        },
        // Only used when the staff app is opened on 5173 directly; via Quarkus (:8080) /api is same-origin
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true
        }
      }
    },

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#framework
    framework: {
      config: {
        notify: {
          position: 'bottom-right',
          timeout: 5000
        }
      },

      // iconSet: 'material-icons', // Quasar icon set
      lang: 'id', // Quasar language pack (component chrome: pagination, date picker, etc.)

      // For special cases outside of where the auto-import strategy can have an impact
      // (like functional components as one of the examples),
      // you can manually specify Quasar components/directives to be available everywhere:
      //
      // components: [],
      // directives: [],

      // Quasar plugins
      plugins: ['Notify', 'Dialog']
    },

    // animations: 'all', // --- includes all animations
    // https://v2.quasar.dev/options/animations
    animations: [],

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#sourcefiles
    sourceFiles: {
      rootComponent: 'src/App.vue',
      router: 'src/router/index',
      store: 'src/store/index',
      pwaRegisterServiceWorker: 'src-pwa/register-service-worker',
      pwaServiceWorker: 'src-pwa/custom-service-worker',
      pwaManifestFile: 'src-pwa/manifest.json',
      electronMain: 'src-electron/electron-main',
      electronPreload: 'src-electron/electron-preload'
      // bexManifestFile: 'src-bex/manifest.json
    },

    // https://v2.quasar.dev/quasar-cli-vite/developing-ssr/configuring-ssr
    ssr: {
      prodPort: 3000, // The default port that the production server should use
      // (gets superseded if process.env.PORT is specified at runtime)

      middlewares: [
        'render' // keep this as last one
      ],

      // extendPackageJson (json) {},
      // extendSSRWebserverConf (esbuildConf) {},

      // manualStoreSerialization: true,
      // manualStoreSsrContextInjection: true,
      // manualStoreHydration: true,
      // manualPostHydrationTrigger: true,

      pwa: false
      // pwaOfflineHtmlFilename: 'offline.html', // do NOT use index.html as name!

      // pwaExtendGenerateSWOptions (cfg) {},
      // pwaExtendInjectManifestOptions (cfg) {}
    },

    // https://v2.quasar.dev/quasar-cli-vite/developing-pwa/configuring-pwa
    pwa: {
      // GenerateSW keeps the service worker declarative. The staff app does not need a custom
      // worker: it only precaches the app shell and never caches authenticated API responses.
      workboxMode: 'GenerateSW',
      injectPwaMetaTags: true,
      swFilename: 'sw.js',
      manifestFilename: 'manifest.json',
      useCredentialsForManifestTag: false,
      extendGenerateSWOptions (cfg) {
        cfg.cacheId = 'pasa-auto-v3'
        cfg.skipWaiting = true
        cfg.clientsClaim = true
        cfg.cleanupOutdatedCaches = true

        // A new build must not be able to answer API calls, management endpoints, the customer
        // portal (it has its own service worker under /app/), or the PWA files themselves with the
        // staff index.html.
        cfg.navigateFallbackDenylist = [
          /^\/(?:api|app|q|health)(?:\/|$)/,
          /^\/swagger-ui(?:\/|$)/,
          /^\/openapi(?:\/|$)/,
          /^\/sw\.js$/,
          /^\/manifest\.json$/,
          /workbox-.*\.js$/
        ]

        // Do not cache /api/*: those responses are personal data behind a bearer token, and the app
        // already keeps an explicit, opt-in IndexedDB read cache. Only immutable third-party assets
        // are cached at runtime; the precache handles the app's own hashed bundles.
        cfg.runtimeCaching = [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-static-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          }
        ]
      }
    },

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/developing-cordova-apps/configuring-cordova
    cordova: {
      // noIosLegacyBuildFlag: true, // uncomment only if you know what you are doing
    },

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/developing-capacitor-apps/configuring-capacitor
    capacitor: {
      hideSplashscreen: true
    },

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/developing-electron-apps/configuring-electron
    electron: {
      // extendElectronMainConf (esbuildConf) {},
      // extendElectronPreloadConf (esbuildConf) {},

      // extendPackageJson (json) {},

      // Electron preload scripts (if any) from /src-electron, WITHOUT file extension
      preloadScripts: ['electron-preload'],

      // specify the debugging port to use for the Electron app when running in development mode
      inspectPort: 5858,

      bundler: 'packager', // 'packager' or 'builder'

      packager: {
        // https://github.com/electron-userland/electron-packager/blob/master/docs/api.md#options

        // OS X / Mac App Store
        // appBundleId: '',
        // appCategoryType: '',
        // osxSign: '',
        // protocol: 'myapp://path',

        // Windows only
        // win32metadata: { ... }
      },

      builder: {
        // https://www.electron.build/configuration/configuration

        appId: 'com.github.b3kt.webui'
      }
    },

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/developing-browser-extensions/configuring-bex
    bex: {
      // extendBexScriptsConf (esbuildConf) {},
      // extendBexManifestJson (json) {},

      /**
       * The list of extra scripts (js/ts) not in your bex manifest that you want to
       * compile and use in your browser extension. Maybe dynamic use them?
       *
       * Each entry in the list should be a relative filename to /src-bex/
       *
       * @example [ 'my-script.ts', 'sub-folder/my-other-script.js' ]
       */
      extraScripts: []
    }
  }
})
