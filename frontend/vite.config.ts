import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@shared": path.resolve(__dirname, "../shared"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // 拆开大依赖，避免单个 chunk 过大：本机 esbuild 在渲染阶段处理大 chunk 时
        // 会写临时文件再删除，Windows 上偶发 Access is denied（与业务代码无关）
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          icons: ["lucide-react"],
          capture: ["html2canvas"],
          pptx: ["pptxgenjs", "jszip"],
        },
      },
    },
  },
})
