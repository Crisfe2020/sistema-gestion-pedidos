import { Aviso, Resultado } from '../componentes/basicos.jsx';
import { Mapa } from '../componentes/Mapa.jsx';
import { cantidad, dia, duracion, fechaHora, horaCorta, useConsulta, useEnVivo } from '../utiles.js';

const ETAPAS = { pendiente: 'Recibido', en_preparacion: 'En preparación', listo: 'Listo para envío', en_ruta: 'En ruta', entregado: 'Entregado' };
const TITULO = {
  pendiente: 'Recibimos tu pedido', en_preparacion: 'Estamos preparando tu pedido', listo: 'Tu pedido está listo para salir',
  en_ruta: 'Tu pedido va en camino', entregado: 'Entregamos tu pedido', fallido: 'No pudimos entregar tu pedido', cancelado: 'Tu pedido fue cancelado',
};

function turno({ entregasAntes, repartidor }) {
  return entregasAntes === 0 ? `Eres la próxima entrega de ${repartidor}.` : `${repartidor} hace ${cantidad(entregasAntes, 'entrega')} antes de la tuya.`;
}

function EnRuta({ entrega }) {
  const { posicion, destino, minutos, pin } = entrega;
  const puntos = [];
  if (destino) puntos.push({ ...destino, tipo: 'destino', texto: 'Tu dirección' });
  if (posicion) puntos.push({ ...posicion, tipo: 'repartidor', etiqueta: entrega.repartidor[0], texto: entrega.repartidor });
  return (
    <>
      <section className="tarjeta llegada">
        <p>Llega en unos</p>
        <p className="cifra">{duracion(minutos)}</p>
        <p>{turno(entrega)}</p>
      </section>
      <section className="tarjeta codigo">
        <h2>Tu código de entrega</h2>
        <p className="cifra">{pin}</p>
        <p>Díselo al repartidor solo cuando recibas el pedido.</p>
      </section>
      <Mapa nombre="Ubicación del repartidor" puntos={puntos} lineas={posicion && destino ? [[posicion, destino]] : []} />
      <small>{posicion ? `La línea es una guía, no el recorrido exacto. Última ubicación: ${horaCorta(posicion.fecha)}` : 'La ubicación aparecerá cuando el repartidor la comparta.'}</small>
    </>
  );
}

function Contenido({ vista }) {
  const { estado, entrega, etapas, productos } = vista;
  const actual = etapas.findLastIndex((e) => e.fecha);
  return (
    <>
      <p>{vista.empresa}, pedido {vista.numero}</p>
      <h1>{TITULO[estado]}</h1>
      {estado === 'fallido' && <Aviso tipo="neutro">La empresa te contactará para acordar otra fecha.</Aviso>}
      {!['entregado', 'fallido', 'cancelado', 'en_ruta'].includes(estado) && <p>Entrega programada para el {dia(vista.fechaEntrega)}.</p>}
      {entrega && <EnRuta entrega={entrega} />}
      {!['fallido', 'cancelado'].includes(estado) && (
        <ol className="etapas" aria-label="Avance del pedido">
          {etapas.map((e, i) => (
            <li key={e.estado} className={e.fecha ? 'hecho' : ''} aria-current={i === actual ? 'step' : undefined}>
              <strong>{ETAPAS[e.estado]}</strong>
              {e.fecha && <small>{fechaHora(e.fecha)}</small>}
            </li>
          ))}
        </ol>
      )}
      <section className="tarjeta">
        <h2>Productos</h2>
        <ul className="productos">{productos.map((p) => <li key={p.nombre}><strong>{p.cantidad}</strong><span>{p.nombre}</span></li>)}</ul>
      </section>
    </>
  );
}

export function Seguimiento({ token }) {
  const consulta = useConsulta('verSeguimiento', { token });
  useEnVivo(consulta.recargar, token);
  return (
    <main className="seguimiento">
      <Resultado consulta={consulta}>{(vista) => <Contenido vista={vista} />}</Resultado>
    </main>
  );
}
