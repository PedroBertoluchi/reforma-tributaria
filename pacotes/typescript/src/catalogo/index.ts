import { Calculadora as CalculadoraBase } from "../calculadora.js";
import { buscar, type ItemDeCatalogo } from "./busca.js";

export * from "../index.js";

export class Calculadora extends CalculadoraBase {
  /**
   * Busca por código ou por palavras da descrição, sem acento. Com `data`, só os vigentes.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  buscarNcm(consulta: string, data?: string): ItemDeCatalogo[] {
    return buscar(this.tabelas, "ncm", consulta, data);
  }

  /**
   * Busca por código ou por palavras da descrição, sem acento. Com `data`, só os vigentes.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  buscarNbs(consulta: string, data?: string): ItemDeCatalogo[] {
    return buscar(this.tabelas, "nbs", consulta, data);
  }
}

export type { ItemDeCatalogo } from "./busca.js";
