import {
  aliquotaDoSeletivo,
  Calculadora,
  cobranca,
  type Classificacao,
  type Roc,
} from "@bertoluchi/reforma-tributaria";
import { exemplos, populares, tratamentos } from "../../../dados/linguagem.json";
import { base as NOME_BASE, dataBase as DATA_BASE } from "../../../dados/versao.json";
import { INICIO_DA_CBS, INICIO_DAS_ALIQUOTAS_INFORMADAS } from "./datas.js";

export { NOME_BASE, DATA_BASE, exemplos, aliquotaDoSeletivo };
export const COBRANCA = cobranca();
export const CLASSIFICACAO_COMUM = "000001";
export const CST_COMUM = "000";

const TRIBUTO_SELETIVO = 1;
const ALIQUOTAS_DE_SONDAGEM = { cbs: "1", ibsEstadual: "1", ibsMunicipal: "1" };

export type Tipo = "ncm" | "nbs";
export type TratamentoNomeado = Omit<(typeof tratamentos)[number], "perguntas"> & {
  perguntas?: Record<string, string>;
  direto?: string[];
  soCompleto?: boolean;
  prefixosDaLei?: string[];
};

const NOMEADOS = tratamentos as TratamentoNomeado[];

export interface Popular {
  nome: string;
  termos: string[];
  tipo: string;
  codigo?: string;
  cClassTrib?: string;
  aviso?: string;
  combustivel?: boolean;
  opcoes?: { rotulo: string; codigo: string; cClassTrib?: string }[];
}

export const POPULARES = populares as Popular[];

export interface Seletivo {
  cst: string;
  cClassTrib: string;
  adValorem?: string;
  adRem?: string;
  base?: string;
  quantidade?: string;
  unidade?: string;
  impostoInformado?: string;
}

export interface Pedido {
  tipo: Tipo | null;
  codigo: string;
  cClassTrib: string;
  cst?: string;
  valor: string;
  quantidade?: string;
  unidade?: string;
  regular?: string;
  seletivo?: Seletivo;
}

export interface Nominais {
  cbs: string;
  ibsEstadual: string;
  ibsMunicipal: string;
}

export interface Contexto {
  data: string;
  hora?: string;
  uf: string;
  municipio: number;
  nominais?: Nominais;
  compra?: { tpEnteGov: number };
}

export type Resultado =
  { ok: true; entrada: object; saida: Roc } | { ok: false; entrada: object; tipo: string; detalhe: string };

interface ClassificacoesSeparadas {
  cbs: Classificacao[];
  seletivo: Classificacao[];
}

export class Motor extends Calculadora {
  readonly #municipiosPadrao = new Map<string, number>();

  readonly #porData = new Map<string, ClassificacoesSeparadas>();

  separadas(data: string): ClassificacoesSeparadas {
    let separadas = this.#porData.get(data);
    if (!separadas) {
      separadas = this.#separar(data);
      this.#porData.set(data, separadas);
    }
    return separadas;
  }

  #separar(data: string): ClassificacoesSeparadas {
    const doSeletivo = new Set(
      this.tabelas
        .linhas("tributosSituacoes")
        .filter(({ tributo }) => tributo === TRIBUTO_SELETIVO)
        .map(({ situacao }) => situacao),
    );
    const separadas: ClassificacoesSeparadas = { cbs: [], seletivo: [] };
    for (const classificacao of this.classificacoes(data)) {
      const grupo = doSeletivo.has(this.#situacaoDaClassificacao(classificacao)) ? "seletivo" : "cbs";
      separadas[grupo].push(classificacao);
    }
    return separadas;
  }

  #situacaoDaClassificacao({ codigo, inicio, fim, tipoAliquota, nomenclatura }: Classificacao): number {
    const linha = this.tabelas
      .por("classificacoes", "codigo", codigo)
      .find(
        (candidata) =>
          candidata.inicio === inicio &&
          candidata.fim === fim &&
          candidata.tipoAliquota === tipoAliquota &&
          candidata.nomenclatura === nomenclatura,
      );
    return linha!.situacao;
  }

  #classificacao(cClassTrib: string, data: string): Classificacao | undefined {
    return this.separadas(data).cbs.find((classificacao) => classificacao.codigo === cClassTrib);
  }

  cst(cClassTrib: string, data: string): string {
    return this.#classificacao(cClassTrib, data)?.cst ?? cClassTrib.slice(0, 3);
  }

  cstSeletivo(cClassTrib: string, data: string): string {
    return this.separadas(data).seletivo.find((classificacao) => classificacao.codigo === cClassTrib)?.cst ?? CST_COMUM;
  }

  descricao(cClassTrib: string, data: string): string {
    return this.#classificacao(cClassTrib, data)?.descricao ?? cClassTrib;
  }

  nomeado(cClassTrib: string): TratamentoNomeado | undefined {
    return NOMEADOS.find((tratamento) => tratamento.cClassTrib === cClassTrib);
  }

  /** A condição do tratamento, dita para os produtos daquele código quando a lei os distingue. */
  condicao(cClassTrib: string, codigo: string): string {
    const nomeado = this.nomeado(cClassTrib);
    const [maisEspecifica] = Object.entries(nomeado?.perguntas ?? {})
      .filter(([prefixo]) => codigo.startsWith(prefixo))
      .sort(([a], [b]) => b.length - a.length);
    return maisEspecifica?.[1] ?? nomeado?.pergunta ?? "";
  }

  /** Tratamentos que a lei dá ao código e que a base não liga a ele. */
  admitidosPelaLei(codigo: string): string[] {
    return NOMEADOS.filter(({ prefixosDaLei }) => prefixosDaLei?.some((prefixo) => codigo.startsWith(prefixo))).map(
      ({ cClassTrib }) => cClassTrib,
    );
  }

  nomeDoTratamento(cClassTrib: string, data: string): string {
    return this.nomeado(cClassTrib)?.nome ?? this.descricao(cClassTrib, data);
  }

  ligados(tipo: Tipo, codigo: string, data: string): { cClassTrib: string; prefixo: string }[] {
    const achados = [];
    for (const tratamento of this.tratamentosDoItem(codigo, data)) {
      if (tratamento.nomenclatura !== tipo) continue;
      for (let tamanho = codigo.length; tamanho > 0; tamanho--) {
        const prefixo = codigo.slice(0, tamanho);
        if (this.#aplicaNaCbs(tipo, prefixo, tratamento.cClassTrib, data)) {
          achados.push({ cClassTrib: tratamento.cClassTrib, prefixo });
          break;
        }
      }
    }
    return achados;
  }

  #aplicaNaCbs(tipo: Tipo, prefixo: string, cClassTrib: string, data: string): boolean {
    return this.tabelas.por(`${tipo}Aplicavel`, tipo, prefixo).some((linha) => {
      const classificacao = this.tabelas.um("classificacoes", "id", linha.classificacao, data);
      if (classificacao?.codigo !== cClassTrib) return false;
      const tributos = this.tabelas.por("tributosSituacoes", "situacao", classificacao.situacao);
      return !tributos.some(({ tributo }) => tributo === TRIBUTO_SELETIVO);
    });
  }

  municipioPadrao(uf: string): number {
    let municipio = this.#municipiosPadrao.get(uf);
    if (municipio === undefined) {
      municipio = this.municipios(uf)[0]!.codigo;
      this.#municipiosPadrao.set(uf, municipio);
    }
    return municipio;
  }

  montar(contexto: Contexto, pedidos: Pedido[]): object {
    return {
      id: "calculo",
      versao: "1.0.0",
      dhFatoGerador: contexto.data + "T" + (contexto.hora || "12:00") + ":00-03:00",
      municipio: contexto.municipio,
      uf: contexto.uf,
      ...(contexto.compra ? { gCompraGov: contexto.compra } : {}),
      itens: pedidos.map((pedido, posicao) => this.#montarItem(contexto, pedido, posicao + 1)),
    };
  }

  #montarItem(contexto: Contexto, pedido: Pedido, numero: number): object {
    const { seletivo, regular } = pedido;
    const comTaxa = seletivo && (seletivo.adValorem !== undefined || seletivo.adRem !== undefined);
    const taxas = comTaxa
      ? { impostoSeletivo: semVazios({ adValorem: seletivo.adValorem, adRem: seletivo.adRem }) }
      : {};
    return semVazios({
      numero,
      ncm: pedido.tipo === "ncm" ? pedido.codigo : undefined,
      nbs: pedido.tipo === "nbs" ? pedido.codigo : undefined,
      cst: pedido.cst || this.cst(pedido.cClassTrib, contexto.data),
      cClassTrib: pedido.cClassTrib,
      baseCalculo: seletivo ? undefined : pedido.valor,
      quantidade: pedido.quantidade || (seletivo ? "1" : undefined),
      unidade: pedido.unidade || (seletivo ? "UN" : undefined),
      tributacaoRegular: regular ? { cst: this.cst(regular, contexto.data), cClassTrib: regular } : undefined,
      impostoSeletivo: seletivo ? this.#montarSeletivo(pedido, seletivo) : undefined,
      aliquotasNominais: aliquotasDoItem(contexto, taxas),
    });
  }

  #montarSeletivo(pedido: Pedido, seletivo: Seletivo): object {
    return semVazios({
      cst: seletivo.cst,
      cClassTrib: seletivo.cClassTrib,
      baseCalculo: seletivo.base || pedido.valor,
      quantidade: seletivo.quantidade || pedido.quantidade || "1",
      unidade: seletivo.unidade || pedido.unidade || "UN",
      impostoInformado: seletivo.impostoInformado,
    });
  }

  rodar(contexto: Contexto, pedidos: Pedido[]): Resultado {
    const entrada = this.montar(contexto, pedidos);
    const resposta = this.executar("regime-geral", JSON.stringify(entrada));
    if (resposta.status === 200) return { ok: true, entrada, saida: resposta.corpo as Roc };
    const corpo = resposta.corpo as { type: string; detail: string };
    return { ok: false, entrada, tipo: corpo.type, detalhe: corpo.detail };
  }

  oficialDoSeletivo(contexto: Contexto, pedido: Pedido): { adValorem: string; adRem: string } | null {
    if (!pedido.seletivo) return null;
    const { adValorem, adRem, ...seletivo } = pedido.seletivo;
    const sondagem = { ...contexto, nominais: ALIQUOTAS_DE_SONDAGEM };
    const resultado = this.rodar(sondagem, [{ ...pedido, seletivo }]);
    const imposto = resultado.ok ? resultado.saida.objetos.at(-1)?.tribCalc?.IS : undefined;
    if (imposto?.pIS === undefined) return null;
    const porUnidade = imposto.pISEspec === undefined ? "" : String(imposto.pISEspec);
    return { adValorem: String(imposto.pIS), adRem: porUnidade };
  }

  pagaSeletivo(contexto: Contexto, pedido: Pedido): boolean {
    if (!pedido.tipo || contexto.data < INICIO_DA_CBS) return false;
    const { seletivo, ...semSeletivo } = pedido;
    const data = contexto.data < INICIO_DAS_ALIQUOTAS_INFORMADAS ? INICIO_DAS_ALIQUOTAS_INFORMADAS : contexto.data;
    const sondagem = { ...contexto, data, nominais: contexto.nominais ?? ALIQUOTAS_DE_SONDAGEM };
    const resultado = this.rodar(sondagem, [{ ...semSeletivo, cClassTrib: CLASSIFICACAO_COMUM, cst: CST_COMUM }]);
    return !resultado.ok && /imposto-seletivo/.test(resultado.tipo);
  }
}

function aliquotasDoItem({ data, nominais }: Contexto, taxas: object): object | undefined {
  const doGrupo = data >= INICIO_DAS_ALIQUOTAS_INFORMADAS ? nominais : undefined;
  const aliquotas = { ...doGrupo, ...taxas };
  return Object.keys(aliquotas).length ? aliquotas : undefined;
}

function semVazios<T extends object>(objeto: T): T {
  const preenchidos = Object.entries(objeto).filter(([, valor]) => valor !== undefined && valor !== "");
  return Object.fromEntries(preenchidos) as T;
}
