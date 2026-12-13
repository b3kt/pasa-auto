// Configuration for the customer portal app (PASA AUTO customer self-service).
// It is a standalone Quasar project: it shares no source with the staff app in ../webui and talks
// to the same backend through the /api/customer/* endpoints.
// Deployed by the ../webui build into the admin bundle under /app/, hence publicPath/vueRouterBase.
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app/wrappers'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

// Print templates are template literals with embedded JS (`${data.x}`, IIFEs). Importing one with
// `?compiled` turns it into a render function at build time (same approach as the staff app). This
// keeps the faktur markup in one data-bound string without `new Function`, which the production CSP
// (script-src 'self', no 'unsafe-eval') blocks.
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
    // https://v2.quasar.dev/quasar-cli-vite/boot-files
    boot: [
      'theme',
      'stores',
      'i18n',
      'axios',
      'auth'
    ],

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#css
    css: [
      'app.scss'
    ],

    // https://github.com/quasarframework/quasar/tree/dev/extras
    // Only the sets the portal actually uses: every extra adds its full CSS to the render-blocking
    // stylesheet and its font to the service worker precache (mdi-v7 alone was ~300 KB of CSS)
    extras: [
      'roboto-font',
      'material-icons'
    ],

    // Full list of options: https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#build
    build: {
      target: {
        browser: ['es2022', 'firefox115', 'chrome115', 'safari14'],
        node: 'node20'
      },

      // Hash mode keeps every customer URL under the /app/ prefix the bundle is served from, so a
      // deep link (or a page refresh) never needs a server-side fallback to app/index.html.
      vueRouterMode: 'hash', // available values: 'hash', 'history'
      vueRouterBase: '/app/',

      // The bundle is copied into the admin SPA's dist as the app/ subdirectory, so every asset
      // URL has to be absolute and prefixed with /app/
      publicPath: '/app/',

      gzip: true,

      extendViteConf(viteConf) {
        viteConf.plugins = [...(viteConf.plugins || []), compiledTemplatePlugin()]
      },

      vitePlugins: [
        ['@intlify/unplugin-vue-i18n/vite', {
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

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#devserver
    devServer: {
      // Listen on all interfaces so other devices on the LAN can reach it
      host: '0.0.0.0',
      // 5173 belongs to the staff app's dev server (and to the Quinoa dev proxy)
      port: 5174,
      open: false, // opens browser window automatically
      // Only used when the portal is opened on 5174 directly; via Quarkus (:8080/app/) /api is same-origin
      proxy: {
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

      // Quasar plugins
      plugins: ['Notify', 'Dialog']
    },

    animations: [],

    // https://v2.quasar.dev/quasar-cli-vite/quasar-config-file#sourcefiles
    sourceFiles: {
      rootComponent: 'src/App.vue',
      router: 'src/router/index',
      store: 'src/store/index'
    },

    // https://v2.quasar.dev/quasar-cli-vite/developing-ssr/configuring-ssr
    ssr: {
      prodPort: 3000, // The default port that the production server should use
      // (gets superseded if process.env.PORT is specified at runtime)

      middlewares: [
        'render' // keep this as last one
      ],

      pwa: false
    },

    // https://v2.quasar.dev/quasar-cli-vite/developing-pwa/configuring-pwa
    pwa: {
      // InjectManifest compiles src-pwa/custom-service-worker.js so the cache policy stays explicit
      // (shell-only precache, no /api cache - see that file).
      workboxMode: 'InjectManifest', // 'GenerateSW' or 'InjectManifest'
      injectPwaMetaTags: true,
      swFilename: 'sw.js',
      manifestFilename: 'manifest.json',
      useCredentialsForManifestTag: false,

      extendPWACustomSWConf(cfg) {
        // The service worker is a separate esbuild pass that inherits build.target.browser, whose
        // oldest member (safari14) makes esbuild refuse to emit Workbox v7's async destructuring
        // ("Transforming destructuring ... is not supported yet"). The worker only runs where
        // service workers exist, so pin it to es2020 (Safari 14 supports this) instead.
        cfg.target = 'es2020'
      }
    }
  }
})
