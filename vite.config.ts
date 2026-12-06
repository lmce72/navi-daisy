import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const isSingleFile = process.env.SINGLE_FILE === '1'

export default defineConfig({
  base: './',
  plugins: isSingleFile ? [vue(), tailwindcss(), viteSingleFile()] : [vue(), tailwindcss()],
  build: isSingleFile
    ? {
        outDir: 'dist-file',
      }
    : undefined,
})
