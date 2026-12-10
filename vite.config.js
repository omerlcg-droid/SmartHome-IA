import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// La raíz se mantiene en E:\SmartHome-IA para que index.html siga siendo
// la página principal y las demás habitaciones conserven sus rutas actuales.
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

// Entradas multipágina: se agregan solo las páginas que ya existen en el repo.
// No se modifica el contenido de Sala, Cocina, Baño ni de la portada.
const candidatePages = {
  home: 'index.html',
  sala: 'Habitaciones/Sala/Sala.html',
  cocina: 'Habitaciones/Cocina/Cocina.html',
  dormitorio: 'Habitaciones/Dormitorio/Dormitorio.html',
  bano: 'habitaciones/bano/bano.html'
};

const htmlInputs = Object.fromEntries(
  Object.entries(candidatePages)
    .map(([name, relativePath]) => [name, path.resolve(projectRoot, relativePath)])
    .filter(([, absolutePath]) => existsSync(absolutePath))
);

export default defineConfig({
  root: projectRoot,
  base: '/',
  appType: 'mpa',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    open: '/index.html'
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: htmlInputs
    }
  }
});
