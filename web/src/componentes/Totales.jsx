import { dinero } from '../utiles.js';

export function Totales({ totales, descuentoPct }) {
  return (
    <dl className="totales">
      <dt>Subtotal</dt><dd>{dinero(totales.subtotal)}</dd>
      <dt>Descuento ({descuentoPct} %)</dt><dd>{dinero(-totales.descuento)}</dd>
      <dt>IVA</dt><dd>{dinero(totales.iva)}</dd>
      <dt className="total">Total</dt><dd className="total">{dinero(totales.total)}</dd>
    </dl>
  );
}
