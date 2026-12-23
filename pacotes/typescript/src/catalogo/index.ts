import { Calculadora as CalculadoraBase } from "../calculadora.js";
import { buscar, type ItemDeCatalogo } from "./busca.js";

export class Calculadora extends CalculadoraBase {
  buscarNcm(consulta: string, data?: string): ItemDeCatalogo[] {
    return buscar(this.base, "ncm", consulta, data);
  }

  buscarNbs(consulta: string, data?: string): ItemDeCatalogo[] {
    return buscar(this.base, "nbs", consulta, data);
  }
}

export type { ItemDeCatalogo } from "./busca.js";
