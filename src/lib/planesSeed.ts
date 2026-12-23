import type { Plan } from './types';

/**
 * Planes iniciales del SPEC §8.3.
 *
 * El campo `textoCliente` va EXACTAMENTE como lo pasó el usuario: no corregir
 * precios, gigas, duración de promociones ni "armonizar" nada.
 */
export function crearPlanesIniciales(ahora: string = new Date().toISOString()): Plan[] {
  return [
    {
      id: 'pro-9',
      nombre: 'Plan Pro 9',
      tipo: 'pospago',
      precioPrimerMes: '$179/mes',
      precioDespues: '$179/mes',
      activo: true,
      textoCliente: `Plan Pro 9:

✨ 9 GB x mes
📲 WhatsApp, Instagram, Facebook ✨ ILIMITADOS
📞 Llamadas y SMS ilimitados
💸 $179 al mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-11',
      nombre: 'Plan PRO 11',
      tipo: 'pospago',
      precioPrimerMes: '$105 primer mes',
      precioDespues: '$209/mes',
      activo: true,
      textoCliente: `Plan PRO 11

📱 11GB + 11GB X3 meses = 22GB AL MES (luego 11GB al mes)
📲 WhatsApp, Instagram y Facebook ilimitados permanentes.
🌎 Roaming en EE. UU., Canadá y Puerto Rico.
💻 Hotspot incluido.
📞 Llamadas y SMS ilimitados.
💸 $105 primer mes, luego $209/mes.`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-13',
      nombre: 'PLAN PRO 13 ILIMITADO',
      tipo: 'pospago',
      precioPrimerMes: '$120 primer mes',
      precioDespues: '$239/mes',
      activo: true,
      textoCliente: `📦 PLAN *PRO 13 ILIMITADO*

📲 Datos ilimitados por 12 meses (PUJ: Política de Uso Justo, 60 GB). Después de los 12 meses, 13 GB mensuales.
📲 WhatsApp, Instagram y Facebook ilimitados permanentemente.
📞 Llamadas y SMS ILIMITADOS
💻 Hotspot incluido
💰 Solo $120 el primer mes, luego $239/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-16',
      nombre: 'PLAN PRO 16',
      tipo: 'pospago',
      precioPrimerMes: '$135 primer mes',
      precioDespues: '$269/mes',
      activo: true,
      textoCliente: `🎶 PLAN *PRO 16*

📲 16 GB de internet (+ 16 GB extras x 3 meses)
📱 WhatsApp, Instagram y Facebook ilimitadas.
📞 Llamadas y SMS ILIMITADOS
▶️ YouTube y TikTok ilimitado x 3 meses
💻 Hotspot incluido
💰 Solo $135 el primer mes, luego $269/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-20',
      nombre: 'PLAN PRO 20',
      tipo: 'pospago',
      precioPrimerMes: '$155/mes (2 meses)',
      precioDespues: '$309/mes',
      activo: true,
      textoCliente: `Plan PRO 20 y disfruta de:

✅ Meses 1 y 2: Gigas ILIMITADOS + YouTube Premium gratis por 3 meses.
✅ Meses 3 al 6: 40 GB mensuales (Gigas Dobles).
✅ Mes 7 en adelante: 20 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify, HBO Max, Disney+, ViX, Crunchyroll y llamadas ilimitadas + YouTube y TikTok ilimitados por 3 meses + Hotspot y Pasaporte Movistar.

💰 Solo $155 al mes
📅 Los primeros 2 meses, luego $309/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-30',
      nombre: 'PLAN PRO 30',
      tipo: 'pospago',
      precioPrimerMes: '$185/mes (2 meses)',
      precioDespues: '$369/mes',
      activo: true,
      textoCliente: `🎶 PLAN *PRO 30*

✅ Meses 1 al 3: Gigas ILIMITADOS + YouTube Premium gratis por 3 meses.
✅ Meses 4 al 12: 60 GB mensuales (Gigas Dobles).
✅ Mes 13 en adelante: 30 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify, YouTube, TikTok, HBO Max, Disney+, ViX, Crunchyroll y llamadas ilimitadas + Hotspot y Pasaporte Movistar.

💰 Solo $185 al mes
📅 Los primeros 2 meses, luego $369/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-ilimitado',
      nombre: 'PLAN PRO ILIMITADO',
      tipo: 'pospago',
      precioPrimerMes: '$300/mes (2 meses)',
      precioDespues: '$599/mes',
      activo: true,
      textoCliente: `🌐 PLAN *PRO ILIMITADO*

♾️ TODO ILIMITADO
📱 Apps, llamadas, mensajes... ¡sin límites!
✈️ Para uso en México, Estados Unidos, Canadá y Puerto Rico.
▶️ Licencia de YouTube Premium x 3 meses
🪪 Pasaporte Movistar
💻 Hotspot incluido
💰 Solo $300 al mes
📅 Los primeros 2 meses, luego $599/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-10-anual',
      nombre: 'PLAN PRO 10 ANUAL',
      tipo: 'pospago',
      precioPrimerMes: '$1,990 (pago único)',
      precioDespues: 'Pago único anual',
      activo: true,
      soloLineaNueva: true,
      textoCliente: `Plan Pro 10 Anual:

✨ 20 GB x 12 meses
📲 WhatsApp, Facebook y Messenger (Para uso en Mx, EUA y Cánada)
📲 TikTok, Instagram y Youtube (Para uso en Mx)
📞 Llamadas ilimitadas (Para Mx, EUA y Cánada)
📶 Hotspot (compartir datos)
💰 Por $ 1,990 (pago único)`,
      notasInternas:
        'Exclusivo para línea nueva. Es anual: $1,990 de pago único por los 12 meses; no se ofrece en portabilidad.',
      actualizadoEn: ahora,
    },
    {
      id: 'recarga-100-porta',
      nombre: 'Recarga $100 (portabilidad prepago)',
      tipo: 'prepago_porta',
      precioPrimerMes: '$100',
      precioDespues: '$100 cada 30 días (mes 2 al 12)',
      activo: true,
      textoCliente: `💚 Recargando $100 te brindamos:

📶 30 GB para navegar por 30 días en tu primera recarga.

✨ Apps ILIMITADAS:
🎬 YouTube, TikTok, ViX, Disney+, HBO Max y Crunchyroll, .
📱 WhatsApp, Facebook, Messenger, Instagram y Spotify.

🎁 Del mes 2 al 12 recibe 10 GB por 30 días con la misma recarga y sigue disfrutando de todas tus apps ilimitadas.`,
      actualizadoEn: ahora,
    },
    {
      id: 'recarga-200-porta',
      nombre: 'Recarga $200 (portabilidad prepago)',
      tipo: 'prepago_porta',
      precioPrimerMes: '$200',
      precioDespues: '$200 cada 30 días (mes 2 al 12)',
      activo: true,
      textoCliente: `💚 Recargando $200 te brindamos:

📶 120 GB para navegar por 30 días en tu primera recarga.

✨ Apps ILIMITADAS:
🎬 YouTube, TikTok, ViX, Disney+, HBO Max y Crunchyroll, .
📱 WhatsApp, Facebook, Messenger, Instagram y Spotify.

🎁 Del mes 2 al 12 recibe 20 GB por 30 días con la misma recarga y sigue disfrutando de todas tus apps ilimitadas.`,
      actualizadoEn: ahora,
    },
    {
      id: 'recarga-100-esim',
      nombre: 'Recarga $100 (línea nueva eSIM)',
      tipo: 'prepago_nueva_esim',
      precioPrimerMes: '$100',
      precioDespues: '$100 cada 28 días (mes 2 al 3)',
      activo: true,
      textoCliente: `💚 Recargando $100, te brindamos 16 GB para navegar por 28 días en tu primera recarga.

📱 Además, cuentas con WhatsApp, Instagram, Facebook, TikTok, YouTube, Spotify, Messenger, Google Maps, Waze, Uber, Disney+, HBO Max, ViX, Crunchyroll, X, Threads, Snapchat, Apple Music, Free Fire y PUBG Mobile ILIMITADOS.

🎁 A partir del segundo y hasta el tercer mes, seguirás recibiendo 8 GB con vigencia de 14 días por la misma recarga.`,
      actualizadoEn: ahora,
    },
  ];
}
