import { useRef, useState } from 'react';
import { MOTIVOS } from '../../../nucleo/reglas.js';
import { useAccion } from '../utiles.js';
import { Aviso, Campo, Dialogo, Pestanas } from './basicos.jsx';

const LADO_FOTO = 720;

/** Reduce la foto para que quepa en el dispositivo sin conexión y se envíe con poca señal. */
async function reducir(archivo) {
  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error('No se pudo leer la foto. Toma otra.');
  });
  const escala = Math.min(1, LADO_FOTO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL('image/jpeg', 0.6);
}

function Foto({ valor, alCambiar, descripcion = 'Foto de la entrega' }) {
  const leer = useAccion(async (archivo) => archivo && alCambiar(await reducir(archivo)));
  return (
    <div className="foto">
      <label className="boton principal">
        {valor ? 'Tomar otra foto' : 'Tomar foto'}
        <input className="oculto" type="file" accept="image/*" capture="environment" onChange={(e) => leer.ejecutar(e.target.files[0])} />
      </label>
      <Aviso>{leer.error}</Aviso>
      {valor && <img className="prueba" src={valor} alt={descripcion} />}
    </div>
  );
}

function Firma({ alCambiar }) {
  const lienzo = useRef(null);
  const trazando = useRef(false);
  const punto = (e) => {
    const { left, top, width, height } = lienzo.current.getBoundingClientRect();
    return [((e.clientX - left) * lienzo.current.width) / width, ((e.clientY - top) * lienzo.current.height) / height];
  };
  const empezar = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pincel = lienzo.current.getContext('2d');
    Object.assign(pincel, { lineWidth: 5, lineCap: 'round', lineJoin: 'round', strokeStyle: '#10163a' });
    pincel.beginPath();
    pincel.moveTo(...punto(e));
    trazando.current = true;
  };
  const trazar = (e) => {
    if (!trazando.current) return;
    const pincel = lienzo.current.getContext('2d');
    pincel.lineTo(...punto(e));
    pincel.stroke();
  };
  const terminar = () => {
    if (trazando.current) alCambiar(lienzo.current.toDataURL('image/png'));
    trazando.current = false;
  };
  const borrar = () => {
    lienzo.current.getContext('2d').clearRect(0, 0, lienzo.current.width, lienzo.current.height);
    alCambiar('');
  };
  return (
    <div>
      <canvas
        ref={lienzo} className="firma" width="640" height="280" role="img" aria-label="Espacio para firmar"
        onPointerDown={empezar} onPointerMove={trazar} onPointerUp={terminar} onPointerCancel={terminar}
      />
      <button type="button" className="tenue" onClick={borrar}>Borrar firma</button>
    </div>
  );
}

export function Entregar({ parada, alGuardar, alCerrar }) {
  const [tipo, setTipo] = useState('pin');
  const [valor, setValor] = useState('');
  const [recibe, setRecibe] = useState('');
  const guardar = useAccion(async () => alGuardar({ id: parada.pedidoId, estado: 'entregada', prueba: { tipo, valor, recibe } }));
  const elegir = (nuevo) => {
    setTipo(nuevo);
    setValor('');
  };
  const completa = tipo === 'pin' ? /^\d{4}$/.test(valor) : valor !== '';
  return (
    <Dialogo titulo={`Entregar ${parada.numero}`} alCerrar={alCerrar}>
      <form className="reparto" onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(); }}>
        <Pestanas nombre="Prueba de entrega" opciones={[['pin', 'Código'], ['foto', 'Foto'], ['firma', 'Firma']]} actual={tipo} alElegir={elegir} />
        {tipo === 'pin' && <Campo etiqueta="Código de 4 dígitos del cliente" ayuda="El cliente lo ve en su enlace de seguimiento." inputMode="numeric" maxLength={4} value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ''))} />}
        {tipo === 'foto' && <Foto valor={valor} alCambiar={setValor} />}
        {tipo === 'firma' && <Firma alCambiar={setValor} />}
        <Campo etiqueta="Quién recibe (opcional)" maxLength={80} value={recibe} onChange={(e) => setRecibe(e.target.value)} />
        <Aviso>{guardar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={!completa || guardar.ocupado}>Confirmar entrega</button>
        </div>
      </form>
    </Dialogo>
  );
}

export function Novedad({ parada, alGuardar, alCerrar }) {
  const [motivo, setMotivo] = useState('ausente');
  const [foto, setFoto] = useState('');
  const obligatoria = motivo === 'ausente';
  const guardar = useAccion(async (formulario) => alGuardar({
    id: parada.pedidoId, estado: 'fallida', motivo, nota: new FormData(formulario).get('nota'), ...(foto && { foto }),
  }));
  return (
    <Dialogo titulo={`Novedad en ${parada.numero}`} alCerrar={alCerrar}>
      <form className="reparto" onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(e.target); }}>
        <Campo etiqueta="Por qué no se entregó" value={motivo} onChange={(e) => setMotivo(e.target.value)} opciones={Object.entries(MOTIVOS)} />
        <p>{obligatoria ? 'Toma una foto de la puerta o la fachada como evidencia de que nadie recibió.' : 'Puedes agregar una foto como evidencia.'}</p>
        <Foto valor={foto} alCambiar={setFoto} descripcion="Foto de la no entrega" />
        <Campo etiqueta="Detalle (opcional)" name="nota" maxLength={200} />
        <Aviso>{guardar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="peligro" disabled={guardar.ocupado || (obligatoria && !foto)}>Registrar novedad</button>
        </div>
      </form>
    </Dialogo>
  );
}
