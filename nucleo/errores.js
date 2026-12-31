/** Error esperado de negocio; `estado` es el código HTTP equivalente. */
export class ErrorDominio extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.name = 'ErrorDominio';
    this.estado = estado;
  }
}
