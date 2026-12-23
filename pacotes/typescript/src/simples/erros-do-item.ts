import type { Decimal } from "../nucleo/decimal.js";
import type { ErroDeItem } from "../tipos.js";
import { converter, FORMATO_DE_ALIQUOTA, FORMATO_DE_VALOR } from "./aliquotas.js";
import type { CampoNumerico, FormatoDeNumero } from "./aliquotas.js";
import type { Falha } from "./nomenclatura.js";
import type { ContextoDoSimples } from "./preparo.js";
import { informado } from "./texto.js";
import type { EstadoItemSimples } from "./tipos.js";

export const VALOR_DO_SELETIVO: CampoNumerico = {
  campo: "valorImpostoSeletivo",
  ausente: "VSN-003",
  invalido: "VSN-003",
};

export class ErrosDoItem {
  estado: EstadoItemSimples = "CALCULADO";
  readonly erros: ErroDeItem[] = [];

  constructor(
    readonly contexto: ContextoDoSimples,
    private readonly indice: number,
    readonly numero: number,
  ) {}

  ponteiro(campo?: string): string {
    return campo === undefined ? `#/itens/${this.indice}` : `#/itens/${this.indice}/${campo}`;
  }

  incluirNoPonteiro(codigo: string, ponteiro: string, detalhe: string): void {
    if (this.estado === "CALCULADO") this.estado = "INCONSISTENCIA_ENTRADA";
    this.erros.push(this.contexto.catalogo.erro(codigo, ponteiro, detalhe));
  }

  incluirNoCampo(codigo: string, campo: string, detalhe: string): void {
    this.incluirNoPonteiro(codigo, this.ponteiro(campo), detalhe);
  }

  conferirNomenclatura(falha: Falha | undefined): boolean {
    if (!falha) return true;
    this.incluirNoPonteiro(falha.codigo, this.ponteiro(falha.campo), falha.mensagem);
    return false;
  }

  lerValor(texto: string | undefined, regra: CampoNumerico): Decimal | undefined {
    const valor = informado(texto);
    if (valor !== undefined) return this.converter(valor, regra, FORMATO_DE_VALOR);
    this.incluirNoCampo(regra.ausente, regra.campo, "O campo é obrigatório e não foi informado.");
    return undefined;
  }

  recusarSeletivo(texto: string | undefined): void {
    const valor = informado(texto);
    if (valor === undefined) return;
    const lido = this.converter(valor, VALOR_DO_SELETIVO, FORMATO_DE_VALOR);
    if (!lido || lido.sinal() === 0) return;
    const detalhe = "O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado";
    this.incluirNoCampo("VSN-035", VALOR_DO_SELETIVO.campo, `${detalhe}, recebido: '${valor}'.`);
  }

  lerAliquota(texto: string | undefined, exigida: boolean, regra: CampoNumerico): Decimal | undefined {
    const valor = informado(texto);
    if (valor !== undefined) return this.converter(valor, regra, FORMATO_DE_ALIQUOTA);
    if (exigida) {
      const detalhe = "A alíquota é exigida para o cálculo do item e não foi informada.";
      this.incluirNoCampo(regra.ausente, regra.campo, detalhe);
    }
    return undefined;
  }

  private converter(valor: string, regra: CampoNumerico, formato: FormatoDeNumero): Decimal | undefined {
    const lido = converter(valor, formato);
    if (typeof lido !== "string") return lido;
    this.incluirNoCampo(regra.invalido, regra.campo, lido);
    return undefined;
  }
}
