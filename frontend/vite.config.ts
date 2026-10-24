import path from 'path';
import { readFileSync } from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // 界面里显示版本号，跟 package.json 单一来源
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    // dev 模式下把 /api 转发到后端，5173 无需配 VITE_API_URL
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // 拆开大依赖，避免单个 chunk 过大：本机 esbuild 在渲染阶段处理大 chunk 时
        // 会写临时文件再删除，Windows 上偶发 Access is denied（与业务代码无关）
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          icons: ['lucide-react'],
          capture: ['html2canvas'],
          pptx: ['pptxgenjs', 'jszip'],
        },
      },
    },
  },
})
