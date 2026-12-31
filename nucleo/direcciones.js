const VIAS = [
  [/^(avenida|av|ave)\.?\s*(calle|cll?|cl)\b\.?|^ac\b\.?/i, 'Avenida Calle'],
  [/^(avenida|av|ave)\.?\s*(carrera|cra|kra|kr|cr)\b\.?|^ak\b\.?/i, 'Avenida Carrera'],
  [/^(carrera|cra|kra|kr|cr|k)\b\.?/i, 'Carrera'],
  [/^(calle|cll|cl|c)\b\.?/i, 'Calle'],
  [/^(diagonal|diag|dg)\b\.?/i, 'Diagonal'],
  [/^(transversal|transv|trans|tv|tr)\b\.?/i, 'Transversal'],
  [/^(avenida|ave|av)\b\.?/i, 'Avenida'],
  [/^(circular|circ|cir|cq)\b\.?/i, 'Circular'],
];

/** Unifica la nomenclatura colombiana: «kra 15 no 42 - 10» → «Carrera 15 # 42-10». */
export function normalizarDireccion(direccion) {
  let texto = String(direccion ?? '').trim().replace(/\s+/g, ' ');
  // «Cra15» llega pegado con frecuencia.
  texto = texto.replace(/^([a-záéíóú]+\.?)(?=\d)/i, '$1 ');
  const via = VIAS.find(([patron]) => patron.test(texto));
  if (via) texto = texto.replace(via[0], via[1]);
  return texto
    .replace(/\s*(#|\bn[°º]|\bnro\b\.?|\bnum(?:ero)?\b\.?|\bno\b\.?)\s*(?=\d)/i, ' # ')
    .replace(/(\d+(?:\s?[a-z])?(?:\s?bis)?(?:\s(?:sur|este))?)\s*[-–]\s*(\d+)/i, '$1-$2')
    .replace(/\s+/g, ' ');
}

/** Celulares colombianos en formato internacional; null si no puede recibir WhatsApp. */
export function numeroWhatsApp(telefono) {
  const digitos = String(telefono ?? '').replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');
  return /^3\d{9}$/.test(digitos) ? `57${digitos}` : null;
}
