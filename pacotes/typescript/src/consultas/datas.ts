import { dataValida } from "../nucleo/calendario.js";
import { erroCampo } from "../nucleo/erros.js";

export function exigirData(data: string): void {
  if (!dataValida(data)) throw erroCampo(`Data inválida: ${String(data).slice(0, 40)}`);
}
