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
      id: 'pro-11',
      nombre: 'Plan PRO 11',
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
      precioPrimerMes: '$120 primer mes',
      precioDespues: '$239/mes',
      activo: true,
      textoCliente: `📦 PLAN *PRO 13 ILIMITADO*

📲 Bono ilimitado por 1 año! (PUJ 60 GB) Despues de los 12 meses 13 GB.
📞 Llamadas y SMS ILIMITADOS
💻 Hotspot incluido
💰 Solo $120 el primer mes, luego $239/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-16',
      nombre: 'PLAN PRO 16',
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
      precioPrimerMes: '$155/mes (2 meses)',
      precioDespues: '$309/mes',
      activo: true,
      textoCliente: `Plan PRO 20 y disfruta de:

✅ Meses 1 y 2: Gigas ILIMITADOS + YouTube Premium gratis.
✅ Meses 3 al 6: 40 GB mensuales (Gigas Dobles).
✅ Mes 7 en adelante: 20 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify y llamadas ilimitadas + YouTube y TikTok ilimitados por 3 meses + Hotspot y Pasaporte Movistar.

💰 Solo $155 al mes
📅 Los primeros 2 meses, luego $309/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-30',
      nombre: 'PLAN PRO 30',
      precioPrimerMes: '$185/mes (2 meses)',
      precioDespues: '$369/mes',
      activo: true,
      textoCliente: `🎶 PLAN *PRO 30*

✅ Meses 1 al 3: Gigas ILIMITADOS + YouTube Premium gratis por 2 meses.
✅ Meses 4 al 12: 60 GB mensuales (Gigas Dobles).
✅ Mes 13 en adelante: 30 GB mensuales.

Además incluye: WhatsApp, Instagram, Facebook, Spotify, YouTube, TikTok y llamadas ilimitadas + Hotspot y Pasaporte Movistar.

💰 Solo $185 al mes
📅 Los primeros 2 meses, luego $369/mes`,
      actualizadoEn: ahora,
    },
    {
      id: 'pro-ilimitado',
      nombre: 'PLAN PRO ILIMITADO',
      precioPrimerMes: '$300/mes (2 meses)',
      precioDespues: '$599/mes',
      activo: true,
      textoCliente: `🌐 PLAN *PRO ILIMITADO*

♾️ TODO ILIMITADO
📱 Apps, llamadas, mensajes... ¡sin límites!
✈️ Para uso en México, Estados Unidos, Canadá y Puerto Rico.
▶️ Licencia de YouTube Premium x 2 meses
🪪 Pasaporte Movistar
💻 Hotspot incluido
💰 Solo $300 al mes
📅 Los primeros 2 meses, luego $599/mes`,
      actualizadoEn: ahora,
    },
  ];
}
