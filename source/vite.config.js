import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages build: no Base44 build-time plugin or runtime injection.
export default defineConfig({
  plugins: [react()],
});
