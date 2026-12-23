import { calcularOperacao } from "./calculo/regime-geral.js";
import { formaOperacao, type Operacao } from "./calculo/formas.js";
import { aliquotasVigentes, localMudaValor, type Complemento } from "./consultas/aliquotas.js";
import { classificacoes, municipios, situacoes } from "./consultas/listas.js";
import { tratamentosDoItem } from "./consultas/tratamentos.js";
import { aliquotaDoSeletivo, cobranca } from "./consultas/seletivo.js";
import { calcularPedagio, type SaidaPedagio } from "./pedagio/calculo.js";
import { VERSAO } from "./gerado/versao.js";
import type { ModalidadesDeBase, Observacao, Operacao as EntradaDeOperacao, OperacaoPedagio as EntradaDePedagio, Roc, Versao } from "./tipos.js";
import { formaPedagio, type OperacaoPedagio } from "./pedagio/formas.js";
import { nucleoEmbutido } from "./dados.js";
import { ROTAS_BASE } from "./base/rotas.js";
import { ROTAS_OBSERVABILIDADE } from "./observabilidade/rota.js";
import { ErroDeItens } from "./observabilidade/erros.js";
import { receber, type Forma } from "./nucleo/entrada.js";
import { ErroDeCalculo } from "./nucleo/erros.js";
import { ErroDeLeitura, lerJson, type Json } from "./nucleo/json.js";
import { Base, type Nucleo } from "./nucleo/tabelas.js";

export interface Resposta {
  status: number;
  corpo: unknown;
}

export interface Rota {
  forma: Forma;
  assinatura: string;
  receber?: (json: Json) => unknown;
  simples?: boolean;
  executar: (b: Base, entrada: never) => unknown;
}

const PACOTE = "br.gov.serpro.rtc.api.";
const ROTAS: Record<string, Rota> = {
  ...ROTAS_BASE,
  ...ROTAS_OBSERVABILIDADE,
  pedagio: {
    forma: formaPedagio,
    assinatura: `org.springframework.http.ResponseEntity<${PACOTE}model.output.pedagio.PedagioOutput> ${PACOTE}controller.PedagioController.calcularTributo(${PACOTE}model.input.pedagio.PedagioInput)`,
    executar: (b, op: OperacaoPedagio) => calcularPedagio(b, op),
  },
  "regime-geral": {
    forma: formaOperacao,
    assinatura: `org.springframework.http.ResponseEntity<${PACOTE}model.roc.ROCDomain> ${PACOTE}controller.CalculadoraTributoController.calcularTributos(${PACOTE}model.input.OperacaoInput)`,
    executar: (b, op: Operacao) => calcularOperacao(b, op),
  },
};

function comoSimples(r: Resposta, leitura: boolean): Resposta {
  const { detail, instance, status, title, type } = r.corpo as Record<string, unknown>;
  return {
    status: r.status,
    corpo: {
      type: leitura ? "http://localhost/errors/mensagem-incompreensivel" : type,
      title: leitura ? "Mensagem incompreensível" : title,
      status,
      detail,
      instance,
    },
  };
}

export class Calculadora {
  protected readonly base: Base;

  constructor(nucleo: Nucleo = nucleoEmbutido()) {
    this.base = new Base(nucleo);
  }

  executar(rota: string, corpoJson: string): Resposta {
    const nome = rota.replace(/^\/?(api\/)?(calculadora\/)?/, "");
    const destino = this.rota(nome);
    if (!destino) return this.problema(nome, 404, "Rota não encontrada", "erro-de-sistema-nao-previsto", `Rota não encontrada: ${nome}`);
    try {
      const json: Json | undefined = lerJson(corpoJson, destino.simples);
      if (json === undefined || json === null) throw new ErroDeLeitura(`Required request body is missing: public ${destino.assinatura}`, { cause: "vazio" });
      return { status: 200, corpo: destino.executar(this.base, (destino.receber ? destino.receber(json) : receber(destino.forma, json)) as never) };
    } catch (e) {
      const r = this.falha(nome, e);
      return destino.simples ? comoSimples(r, e instanceof ErroDeLeitura) : r;
    }
  }

  calcular(entrada: EntradaDeOperacao): Roc {
    const r = this.executar("regime-geral", JSON.stringify(entrada));
    if (r.status === 200) return r.corpo as Roc;
    const corpo = r.corpo as { title: string; detail: string };
    throw new ErroDeCalculo(corpo.title, corpo.detail, r.status);
  }

  observar(entrada: EntradaDeOperacao): Observacao {
    return this.exigir("observabilidade/regime-geral", entrada) as Observacao;
  }

  calcularBase<M extends keyof ModalidadesDeBase>(modalidade: M, entrada: ModalidadesDeBase[M][0]): ModalidadesDeBase[M][1] {
    return this.exigir(`base-calculo/${modalidade}`, entrada) as ModalidadesDeBase[M][1];
  }

  versao(): Versao {
    return { ...VERSAO };
  }

  aliquotasVigentes(data: string, uf?: string, municipio?: number, complementos?: Complemento[]) {
    return aliquotasVigentes(this.base, data, uf, municipio, complementos);
  }

  localMudaValor(data: string): boolean {
    return localMudaValor(this.base, data);
  }

  calcularPedagio(entrada: EntradaDePedagio): SaidaPedagio {
    return this.exigir("pedagio", entrada) as SaidaPedagio;
  }

  municipios(uf: string) {
    return municipios(this.base, uf);
  }

  classificacoes(data: string) {
    return classificacoes(this.base, data);
  }

  situacoes(data: string) {
    return situacoes(this.base, data);
  }

  tratamentosDoItem(codigo: string, data: string) {
    return tratamentosDoItem(this.base, codigo, data);
  }

  aliquotaDoSeletivo(codigo: string, data: string) {
    return aliquotaDoSeletivo(codigo, data);
  }

  cobranca() {
    return cobranca();
  }

  protected rota(nome: string): Rota | undefined {
    return Object.hasOwn(ROTAS, nome) ? ROTAS[nome] : undefined;
  }

  protected exigir(rota: string, entrada: object): unknown {
    const r = this.executar(rota, JSON.stringify(entrada));
    if (r.status === 200) return r.corpo;
    const corpo = r.corpo as { title: string; detail: string; errors?: ErroDeItens["erros"] };
    if (corpo.errors) throw new ErroDeItens(corpo.errors);
    throw new ErroDeCalculo(corpo.title, corpo.detail, r.status);
  }

  private falha(rota: string, e: unknown): Resposta {
    if (e instanceof ErroDeLeitura) {
      const prefixo = e.cause === "vazio" ? "" : "JSON parse error: ";
      return this.problema(rota, 400, "Erro de sistema não previsto", "erro-de-sistema-nao-previsto", prefixo + e.message);
    }
    if (e instanceof ErroDeItens) {
      const corpo = { detail: e.message, instance: `/api/calculadora/${rota}`, status: e.status, title: "Erros no processamento do cálculo", type: "about:blank", errors: e.erros };
      return { status: e.status, corpo };
    }
    if (e instanceof ErroDeCalculo) {
      if (e.codigo === "CamposInvalidos") return this.problema(rota, 400, "Campos inválidos.", "erro-de-sistema-nao-previsto", e.message);
      const p = this.base.problema(e.codigo);
      return this.problema(rota, e.status, p.titulo, p.caminho, e.message);
    }
    const mensagem = e instanceof Error ? e.message : "Erro inesperado";
    return this.problema(rota, 500, "Erro de sistema não previsto", "erro-de-sistema-nao-previsto", mensagem);
  }

  private problema(rota: string, status: number, title: string, caminho: string, detail: string): Resposta {
    return { status, corpo: { ...(detail && { detail }), instance: `/api/calculadora/${rota}`, status, title, type: `http://localhost/errors/${caminho}` } };
  }
}
