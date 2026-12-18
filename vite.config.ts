import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Offline build (npm run build:offline): removes the online font and icon links,
 * so the single HTML file needs no internet connection.
 */
function offlineHtml(): Plugin {
  return {
    name: 'offline-html',
    transformIndexHtml(html) {
      return html
        .replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '')
        .replace(/<link rel="icon"[^>]*>\s*/g, '')
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const offline = mode === 'offline'
  return {
    // GitHub Pages serves the site from /press-production-dashboard/. Local dev and the offline file use /.
    base: command === 'build' && !offline ? '/press-production-dashboard/' : '/',
    plugins: [vue(), tailwindcss(), ...(offline ? [offlineHtml(), viteSingleFile()] : [])],
  }
})
