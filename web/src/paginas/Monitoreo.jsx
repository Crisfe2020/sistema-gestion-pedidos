import { api, enlacesPublicos, enlaceSeguimiento } from '../api.js';
import { Aviso, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Mapa } from '../componentes/Mapa.jsx';
import { cantidad, fechaHora, horaCorta, useAccion, useConsulta, useEnVivo } from '../utiles.js';
import { puntosDeRuta } from './Rutas.jsx';

const ESTADO_AVISO = { pendiente: 'Por enviar', enviada: 'Enviado', error: 'Falló el envío', sin_contacto: 'Cliente sin contacto' };
const TIPO_AVISO = { despacho: 'Salió a despacho', cerca: 'Está por llegar' };

function Repartidor({ nombre, desde, posicion, ruta }) {
  const paradas = ruta?.paradas ?? [];
  const cuenta = (estado) => paradas.filter((p) => p.estado === estado).length;
  const hechas = cuenta('entregada') + cuenta('fallida');
  const actual = paradas.find((p) => p.estado === 'en_camino');
  return (
    <li>
      <strong>{nombre}</strong>
      {ruta ? (
        <>
          <progress max={paradas.length} value={hechas} aria-label={`Avance de ${nombre}`} />
          <span>{hechas} de {cantidad(paradas.length, 'parada')}{cuenta('fallida') > 0 && `, ${cantidad(cuenta('fallida'), 'novedad', 'novedades')}`}</span>
          {actual && <span>Va hacia {actual.cliente.nombre}</span>}
        </>
      ) : <span>Sin ruta en curso</span>}
      <small>{posicion ? `Ubicación de las ${horaCorta(posicion.fecha)}` : `En jornada desde las ${horaCorta(desde)}, sin ubicación todavía`}</small>
    </li>
  );
}

function enlaceEnvio({ canal, destino, mensaje, seguimiento }) {
  const texto = encodeURIComponent(enlacesPublicos() ? `${mensaje} ${enlaceSeguimiento(seguimiento)}` : mensaje);
  return canal === 'correo' ? `mailto:${destino}?subject=${encodeURIComponent('Tu pedido')}&body=${texto}` : `https://wa.me/${destino}?text=${texto}`;
}

function Avisos() {
  const consulta = useConsulta('listarNotificaciones');
  useEnVivo(consulta.recargar);
  const marcar = useAccion(async (id) => {
    await api('marcarNotificacion', { id, estado: 'enviada' });
    consulta.recargar();
  });
  return (
    <section className="tarjeta">
      <h2>Avisos a clientes</h2>
      <Aviso>{marcar.error}</Aviso>
      <Resultado consulta={consulta} vacio={(l) => l.length === 0 && 'Los avisos aparecen cuando un pedido sale a despacho.'}>
        {(lista) => (
          <ul className="lista">
            {lista.map((n) => (
              <li key={n.id}>
                <span><a href={`#/pedidos/${n.pedidoId}`}>{n.numero}</a> {TIPO_AVISO[n.tipo]}<small className="detalle">{ESTADO_AVISO[n.estado]}, {fechaHora(n.fecha)}</small></span>
                {['pendiente', 'error'].includes(n.estado) && (
                  <a className="boton" href={enlaceEnvio(n)} target="_blank" rel="noreferrer" onClick={() => marcar.ejecutar(n.id)}>
                    Enviar por {n.canal === 'correo' ? 'correo' : 'WhatsApp'}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Resultado>
    </section>
  );
}

export function Monitoreo() {
  const consulta = useConsulta('monitoreo');
  useEnVivo(consulta.recargar);
  return (
    <>
      <Encabezado titulo="Monitoreo" />
      <Resultado consulta={consulta}>
        {({ deposito, repartidores }) => (
          <div className="dos-columnas monitoreo">
            <Mapa
              nombre="Repartidores en vivo"
              puntos={[
                { ...deposito, tipo: 'bodega', etiqueta: 'B', texto: deposito.empresa },
                ...repartidores.flatMap((r) => puntosDeRuta(r.ruta?.paradas ?? [])),
                ...repartidores.filter((r) => r.posicion).map((r) => ({ ...r.posicion, tipo: 'repartidor', etiqueta: r.nombre[0], texto: r.nombre })),
              ]}
            />
            <aside className="tarjeta">
              <h2>{cantidad(repartidores.length, 'repartidor', 'repartidores')} en jornada</h2>
              {repartidores.length === 0 && <p>Aparecen aquí cuando inician su jornada.</p>}
              <ul className="repartidores">{repartidores.map((r) => <Repartidor key={r.id} {...r} />)}</ul>
            </aside>
          </div>
        )}
      </Resultado>
      <Avisos />
    </>
  );
}
