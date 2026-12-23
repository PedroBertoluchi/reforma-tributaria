import { Calculadora as CalculadoraBase } from "../calculadora.js";
import { erroCampo } from "../nucleo/erros.js";
import type { Rota } from "../nucleo/rota.js";
import { ROTAS_SIMPLES } from "./rota.js";
import type { Apuracao, OperacaoSimples, OperacaoSimplesNaoAssistida, SaidaSimples } from "./tipos.js";

export * from "../index.js";

export class Calculadora extends CalculadoraBase {
  /**
   * Calcula IBS e CBS do Simples Nacional. Na apuração `assistida` o item informa as alíquotas;
   * na `naoAssistida` elas vêm de `aliquotasEfetivas`.
   * @throws {ErroDeItens}
   * @throws {ErroDeCalculo}
   */
  calcularSimplesNacional(entrada: OperacaoSimples, apuracao?: "assistida"): SaidaSimples;
  calcularSimplesNacional(entrada: OperacaoSimplesNaoAssistida, apuracao: "naoAssistida"): SaidaSimples;
  calcularSimplesNacional(
    entrada: OperacaoSimples | OperacaoSimplesNaoAssistida,
    apuracao: Apuracao = "assistida",
  ): SaidaSimples {
    if (apuracao !== "assistida" && apuracao !== "naoAssistida") {
      throw erroCampo(`Apuração desconhecida: ${String(apuracao).slice(0, 40)}`);
    }
    const sufixo = apuracao === "naoAssistida" ? "/nao-assistido" : "";
    return this.exigir(`observabilidade/simples-nacional${sufixo}`, entrada) as SaidaSimples;
  }

  protected override rota(nome: string): Rota | undefined {
    return Object.hasOwn(ROTAS_SIMPLES, nome) ? ROTAS_SIMPLES[nome] : super.rota(nome);
  }
}

export type * from "./tipos.js";
