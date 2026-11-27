import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  srcDir: 'src',
  manifest: {
    name: 'Asistente de ventas Movistar',
    description: 'Borradores, datos detectados y ficha de cliente para ventas por chat en Respond.io.',
    // Permisos mínimos: solo el panel lateral y almacenamiento local.
    permissions: ['sidePanel', 'storage'],
    // Solo Respond.io, gob.mx, la tienda Movistar y las APIs de los proveedores de LLM.
    host_permissions: [
      'https://app.respond.io/*',
      'https://www.gob.mx/*',
      'https://tienda.movistar.com.mx/*',
      'https://api.anthropic.com/*',
      'https://opencode.ai/*',
    ],
    action: {
      default_title: 'Abrir asistente de ventas',
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
  },
});
