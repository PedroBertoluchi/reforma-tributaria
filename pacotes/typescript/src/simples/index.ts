import { Calculadora as CalculadoraBase, type Resposta, type Rota } from "../calculadora.js";
import { RecusaSimples, ROTAS_SIMPLES } from "./rota.js";
import type { Apuracao, OperacaoSimples, OperacaoSimplesNaoAssistida, SaidaSimples } from "./tipos.js";

const ROTAS: Record<string, Rota> = ROTAS_SIMPLES;

export class Calculadora extends CalculadoraBase {
  override executar(rota: string, corpoJson: string): Resposta {
    const r = super.executar(rota, corpoJson);
    if (!(r.corpo instanceof RecusaSimples)) return r;
    const nome = rota.replace(/^\/?(api\/)?(calculadora\/)?/, "");
    return { status: 422, corpo: r.corpo.corpo(`/api/calculadora/${nome}`) };
  }

  calcularSimplesNacional(entrada: OperacaoSimples, apuracao?: "assistida"): SaidaSimples;
  calcularSimplesNacional(entrada: OperacaoSimplesNaoAssistida, apuracao: "naoAssistida"): SaidaSimples;
  calcularSimplesNacional(entrada: OperacaoSimples | OperacaoSimplesNaoAssistida, apuracao: Apuracao = "assistida"): SaidaSimples {
    const rota = "observabilidade/simples-nacional" + (apuracao === "naoAssistida" ? "/nao-assistido" : "");
    return this.exigir(rota, entrada) as SaidaSimples;
  }

  protected override rota(nome: string): Rota | undefined {
    return Object.hasOwn(ROTAS, nome) ? ROTAS[nome] : super.rota(nome);
  }
}

export { ErroDeCalculo } from "../nucleo/erros.js";
export { ErroDeItens } from "../observabilidade/erros.js";
export type * from "./tipos.js";
