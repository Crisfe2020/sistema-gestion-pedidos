/* Web Crypto existe igual en Node, Electron, navegadores y el WebView de Android. */
const ITERACIONES = 210_000;
const codificador = new TextEncoder();

const aHex = (datos) => Array.from(new Uint8Array(datos), (b) => b.toString(16).padStart(2, '0')).join('');
const deHex = (hex) => Uint8Array.from(hex.match(/../g), (par) => parseInt(par, 16));

async function derivar(clave, sal, iteraciones) {
  const material = await crypto.subtle.importKey('raw', codificador.encode(clave), 'PBKDF2', false, ['deriveBits']);
  return aHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: sal, iterations: iteraciones }, material, 256));
}

export async function cifrarClave(clave, iteraciones = ITERACIONES) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iteraciones}$${aHex(sal)}$${await derivar(clave, sal, iteraciones)}`;
}

/** Ninguna clave coincide con ella, pero comprobarla cuesta lo mismo que una real. */
export const CLAVE_SENUELO = `pbkdf2$${ITERACIONES}$${'0'.repeat(32)}$${'0'.repeat(64)}`;

export async function verificarClave(clave, guardada) {
  const [, iteraciones, sal, esperado] = guardada.split('$');
  const obtenido = await derivar(clave, deHex(sal), Number(iteraciones));
  let diferencia = 0;
  for (let i = 0; i < esperado.length; i++) diferencia |= esperado.charCodeAt(i) ^ obtenido.charCodeAt(i);
  return diferencia === 0;
}

export const nuevoToken = () => aHex(crypto.getRandomValues(new Uint8Array(32)));

/** Solo se guarda la huella del token: leer la base no permite robar sesiones. */
export async function huella(token) {
  return aHex(await crypto.subtle.digest('SHA-256', codificador.encode(token)));
}
