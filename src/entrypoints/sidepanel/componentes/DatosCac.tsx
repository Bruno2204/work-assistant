import { useMemo, useState } from 'react';
import { formatearBloqueCac, parsearBloqueCac } from '@/lib/cacBloque';

type Props = {
  /** Último texto copiado, para el feedback del botón. */
  copiado: string | null;
  onCopiar: (texto: string) => void;
};

/**
 * Formatea el bloque "Datos CAC" que piden las plantillas internas: CAC, CP y
 * FVC en tres líneas. Si el agente no escribe la fecha se usa la FVC.
 *
 * Solo se muestra en los pasos de CAC (ver `esPasoDeCac`). El texto vive en el
 * componente: al salir del paso se descarta.
 */
export function DatosCac({ copiado, onCopiar }: Props) {
  const [texto, setTexto] = useState('');

  // Un solo reloj por edición: el parseo y el formato usan la misma fecha.
  const bloque = useMemo(() => parsearBloqueCac(texto, new Date()), [texto]);
  const salida = formatearBloqueCac(bloque);
  const hayCac = bloque.cac.trim().length > 0;

  return (
    <section className="tarjeta">
      <div className="card-cabecera">
        <h2>Datos del CAC</h2>
      </div>

      <div className="campo">
        <label htmlFor="datos-cac">Pegá el CAC, la dirección y la fecha</label>
        <textarea
          id="datos-cac"
          rows={5}
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder={`CAC Hermosillo\n\nCalle: Blvd. Solidaridad 56, Col: El Sahuaro, Hermosillo, Sonora, Cp: 83170\n03/11/2026`}
        />
      </div>

      {hayCac && (
        <div className="bloque-separado">
          <div className="acciones-formulario">
            <button
              type="button"
              className="boton boton--chico"
              onClick={() => onCopiar(salida)}
              title="Copia el CAC, el CP y la FVC en tres líneas"
            >
              {copiado === salida ? 'Copiado' : 'Copiar CAC con fecha'}
            </button>
          </div>

          {bloque.origenFecha === 'default' && (
            <p className="campo__ayuda">
              Fecha por defecto: el siguiente día hábil con FVC ({bloque.fecha}).
            </p>
          )}

          {bloque.avisos.length > 0 && (
            <div className="datos-cac__avisos">
              {bloque.avisos.map((aviso) => (
                <p key={aviso} className="aviso aviso--error" role="alert">
                  {aviso}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
