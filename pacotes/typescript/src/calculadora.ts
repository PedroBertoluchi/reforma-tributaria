import { ROTAS_BASE } from "./base/rota.js";
import { ROTAS_REGIME_GERAL } from "./calculo/rota.js";
import { aliquotasVigentes, localMudaValor, type AliquotaVigente, type Complemento } from "./consultas/aliquotas.js";
import { classificacoes, municipios, situacoes } from "./consultas/listas.js";
import type { Classificacao, Municipio, Situacao } from "./consultas/listas.js";
import { aliquotaDoSeletivo, cobranca } from "./consultas/seletivo.js";
import type { AliquotaDoSeletivo, Cobranca, SemPercentualFixo } from "./consultas/seletivo.js";
import { tratamentosDoItem, type TratamentoDoItem } from "./consultas/tratamentos.js";
import { nucleoEmbutido } from "./dados.js";
import { VERSAO } from "./gerado/versao.js";
import { ERRO_NAO_PREVISTO, ErroDeCalculo, erroCampo, erroInterno, MENSAGEM_INESPERADA } from "./nucleo/erros.js";
import { ErroDeCorpoAusente, ErroDeLeitura, lerJson } from "./nucleo/json.js";
import { instancia, type Resposta, type Rota } from "./nucleo/rota.js";
import { conferirNucleo, TabelasDoMotor, type Nucleo } from "./nucleo/tabelas.js";
import { ErroDeItens } from "./observabilidade/erros.js";
import { ROTAS_OBSERVABILIDADE } from "./observabilidade/rota.js";
import { ROTAS_PEDAGIO } from "./pedagio/rota.js";
import { detalheDaLeitura, mensagemDe, noFormatoDoSimples, respostaDeFalha, respostaDeProblema } from "./problema.js";
import { RecusaSimples } from "./simples/recusa.js";
import type {
  ModalidadesDeBase,
  Observacao,
  Operacao as EntradaDeOperacao,
  OperacaoPedagio as EntradaDePedagio,
  Roc,
  SaidaPedagio,
  Versao,
} from "./tipos.js";

export type { Resposta } from "./nucleo/rota.js";

const ROTAS: Record<string, Rota> = {
  ...ROTAS_BASE,
  ...ROTAS_OBSERVABILIDADE,
  ...ROTAS_PEDAGIO,
  ...ROTAS_REGIME_GERAL,
};

const PREFIXO_DA_ROTA = /^\/?(api\/)?(calculadora\/)?/;

function recusarNaoFinito(campo: string, valor: unknown): unknown {
  if (typeof valor === "number" && !Number.isFinite(valor)) {
    throw erroCampo(`Campo '${campo}' inválido: ${valor} não é um número finito`);
  }
  return valor;
}

function erroDeCalculoDe(erro: unknown): ErroDeCalculo {
  if (erro instanceof ErroDeCalculo) return erro;
  if (erro instanceof ErroDeLeitura) return erroCampo(detalheDaLeitura(erro), { cause: erro });
  return erroInterno(mensagemDe(erro) || MENSAGEM_INESPERADA, { cause: erro });
}

/** Calcula CBS, IBS e Imposto Seletivo com as tabelas embutidas ou com as recebidas em `nucleo`. */
export class Calculadora {
  protected readonly tabelas: TabelasDoMotor;

  /** Versões do motor oficial portado, da base embutida e do motor do Simples Nacional. */
  static versaoEmbutida(): Versao {
    return { ...VERSAO };
  }

  /**
   * @param nucleo Tabelas e mensagens no formato de `dados/nucleo.json`; sem ele, vale a base do pacote.
   * @throws {TypeError} Falta tabela, coluna, exceção, mensagem ou problema da base do pacote, ou uma linha não tem
   * um valor para cada coluna.
   */
  constructor(nucleo?: Nucleo) {
    if (nucleo) conferirNucleo(nucleo, nucleoEmbutido());
    this.tabelas = new TabelasDoMotor(nucleo ?? nucleoEmbutido());
  }

  /** Recebe o corpo em JSON e responde no formato do serviço oficial, sem lançar exceção. */
  executar(rota: string, corpoJson: string): Resposta {
    const nome = rota.replace(PREFIXO_DA_ROTA, "");
    const destino = this.rota(nome);
    if (!destino) {
      const naoEncontrada = {
        titulo: "Rota não encontrada",
        caminho: ERRO_NAO_PREVISTO.caminho,
      };
      return respostaDeProblema(nome, 404, naoEncontrada, `Rota não encontrada: ${nome}`);
    }
    try {
      return this.atender(nome, destino, corpoJson);
    } catch (erro) {
      const resposta = respostaDeFalha(this.tabelas, nome, erro);
      return destino.respondeComoSimples ? noFormatoDoSimples(resposta, erro instanceof ErroDeLeitura) : resposta;
    }
  }

  /** Calcula a operação pelo regime geral. @throws {ErroDeCalculo} */
  calcular(entrada: EntradaDeOperacao): Roc {
    return this.exigir("regime-geral", entrada) as Roc;
  }

  /**
   * Calcula item a item; o item com problema volta com o estado e os erros.
   * @throws {ErroDeItens}
   * @throws {ErroDeCalculo}
   */
  observar(entrada: EntradaDeOperacao): Observacao {
    return this.exigir("observabilidade/regime-geral", entrada) as Observacao;
  }

  /** Calcula a base de cálculo da modalidade informada. @throws {ErroDeCalculo} */
  calcularBase<M extends keyof ModalidadesDeBase>(
    modalidade: M,
    entrada: ModalidadesDeBase[M][0],
  ): ModalidadesDeBase[M][1] {
    return this.exigir(`base-calculo/${modalidade}`, entrada) as ModalidadesDeBase[M][1];
  }

  /**
   * Alíquotas de CBS e IBS na data, cada uma com a origem. `complementos` substitui os embutidos.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo}
   */
  aliquotasVigentes(data: string, uf?: string, municipio?: number, complementos?: Complemento[]): AliquotaVigente[] {
    return aliquotasVigentes(this.tabelas, data, uf, municipio, complementos);
  }

  /**
   * Indica se há alíquota própria de UF ou município na data.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  localMudaValor(data: string): boolean {
    return localMudaValor(this.tabelas, data);
  }

  /** Calcula CBS e IBS de um pedágio e rateia pelos trechos. @throws {ErroDeCalculo} */
  calcularPedagio(entrada: EntradaDePedagio): SaidaPedagio {
    return this.exigir("pedagio", entrada) as SaidaPedagio;
  }

  /** Municípios da UF em ordem alfabética. @throws {ErroDeCalculo} */
  municipios(uf: string): Municipio[] {
    return municipios(this.tabelas, uf);
  }

  /**
   * Classificações tributárias vigentes na data, ordenadas por código.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  classificacoes(data: string): Classificacao[] {
    return classificacoes(this.tabelas, data);
  }

  /**
   * Situações tributárias (CST) vigentes na data, ordenadas por código.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  situacoes(data: string): Situacao[] {
    return situacoes(this.tabelas, data);
  }

  /**
   * Classificações que a base vincula ao NCM ou NBS na data.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo}
   */
  tratamentosDoItem(codigo: string, data: string): TratamentoDoItem[] {
    return tratamentosDoItem(this.tabelas, codigo, data);
  }

  /**
   * Alíquota do Imposto Seletivo do NCM ou NBS; `null` quando não há Seletivo na data ou quando o código
   * não tem de 2 a 9 dígitos, sem contar pontos e espaços.
   * @param data AAAA-MM-DD.
   * @throws {ErroDeCalculo} Data inválida.
   */
  aliquotaDoSeletivo(codigo: string, data: string): AliquotaDoSeletivo | SemPercentualFixo | null {
    return aliquotaDoSeletivo(codigo, data);
  }

  /** Início da cobrança, se ainda é provisório, e a fonte. */
  cobranca(): Cobranca {
    return cobranca();
  }

  protected rota(nome: string): Rota | undefined {
    return Object.hasOwn(ROTAS, nome) ? ROTAS[nome] : undefined;
  }

  protected exigir(nome: string, entrada: object): unknown {
    try {
      const destino = this.rota(nome);
      if (!destino) throw erroCampo(`Modalidade desconhecida: ${nome.slice(0, 60)}`);
      const corpo = this.processar(destino, JSON.stringify(entrada, recusarNaoFinito));
      if (corpo instanceof RecusaSimples) throw new ErroDeItens(corpo.erros);
      return corpo;
    } catch (erro) {
      throw erroDeCalculoDe(erro);
    }
  }

  private processar(destino: Rota, corpoJson: string): unknown {
    const json = lerJson(corpoJson, destino.respondeComoSimples);
    if (json === undefined || json === null) {
      throw new ErroDeCorpoAusente(`Required request body is missing: public ${destino.assinatura}`);
    }
    return destino.executar(this.tabelas, destino.receber(json) as never);
  }

  private atender(nome: string, destino: Rota, corpoJson: string): Resposta {
    const corpo = this.processar(destino, corpoJson);
    if (corpo instanceof RecusaSimples) return { status: 422, corpo: corpo.corpo(instancia(nome)) };
    return { status: 200, corpo };
  }
}
