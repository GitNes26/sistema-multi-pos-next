/** Error de negocio del punto de venta, con su código HTTP. */
export class PosError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.name = "PosError"
    this.status = status
  }
}
