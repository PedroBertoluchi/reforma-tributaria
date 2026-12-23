import { dataExiste } from "../nucleo/entrada.js";
import { erroCampo } from "../nucleo/erros.js";

export function exigirData(data: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !dataExiste(data)) throw erroCampo(`Data inválida: ${String(data).slice(0, 40)}`);
}
