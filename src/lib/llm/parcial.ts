/**
 * Extrae lo que ya se puede leer del campo `reply` mientras llega el JSON.
 * Permite mostrar el borrador en vivo sin esperar a que cierre el objeto.
 */
export function extraerReplyParcial(texto: string): string {
  const marca = /"reply"\s*:\s*"/.exec(texto);
  if (!marca) return '';

  let indice = marca.index + marca[0].length;
  let resultado = '';

  while (indice < texto.length) {
    const caracter = texto[indice]!;

    if (caracter === '\\') {
      const siguiente = texto[indice + 1];
      if (siguiente === undefined) break;

      switch (siguiente) {
        case 'n':
          resultado += '\n';
          break;
        case 'r':
          resultado += '\r';
          break;
        case 't':
          resultado += '\t';
          break;
        case '"':
          resultado += '"';
          break;
        case '\\':
          resultado += '\\';
          break;
        case '/':
          resultado += '/';
          break;
        case 'b':
          resultado += '\b';
          break;
        case 'f':
          resultado += '\f';
          break;
        case 'u': {
          const hexadecimal = texto.slice(indice + 2, indice + 6);
          if (hexadecimal.length < 4) return resultado;
          const codigo = Number.parseInt(hexadecimal, 16);
          if (Number.isNaN(codigo)) return resultado;
          resultado += String.fromCharCode(codigo);
          indice += 4;
          break;
        }
        default:
          resultado += siguiente;
      }

      indice += 2;
      continue;
    }

    if (caracter === '"') break;

    resultado += caracter;
    indice += 1;
  }

  return resultado;
}
