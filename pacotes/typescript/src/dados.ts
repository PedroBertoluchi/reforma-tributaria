import { COMPLEMENTOS } from "./gerado/complementos.js";
import { NUCLEO } from "./gerado/nucleo.js";
import type { Complemento } from "./consultas/aliquotas.js";
import type { Nucleo } from "./nucleo/tabelas.js";

let nucleo: Nucleo | undefined;

export const nucleoEmbutido = (): Nucleo => (nucleo ??= JSON.parse(NUCLEO) as Nucleo);
export const complementosEmbutidos = (): Complemento[] => JSON.parse(COMPLEMENTOS) as Complemento[];
