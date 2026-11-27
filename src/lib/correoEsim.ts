/** El sistema solo envía la eSIM a Gmail o iCloud. */

export const DOMINIOS_ESIM = ['gmail.com', 'icloud.com'] as const;

export function dominioDeCorreo(correo: string): string {
  const partes = correo.trim().toLowerCase().split('@');
  return partes.length === 2 ? partes[1]! : '';
}

export function esCorreoEsimValido(correo: string): boolean {
  return (DOMINIOS_ESIM as readonly string[]).includes(dominioDeCorreo(correo));
}
