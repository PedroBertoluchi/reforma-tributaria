import { formaOperacao, type Item, type Operacao } from "../calculo/formas.js";
import {
  cabecalho,
  calcularObjeto,
  montarRoc,
  prepararOperacao,
  type ContextoDaOperacao,
  type Objeto,
} from "../calculo/regime-geral.js";
import { conferir, type Violacao } from "../nucleo/entrada.js";
import { publicar } from "../nucleo/formato.js";
import type { Json } from "../nucleo/json.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { Observacao, TributacaoDoItem } from "../tipos.js";
import { detalheDaExcecao, ErroDeItens, validacoes } from "./erros.js";

export interface Observada {
  valor: Operacao;
  violacoes: Violacao[];
}

interface ViolacoesSeparadas {
  globais: Violacao[];
  porItem: Map<number, Violacao[]>;
}

interface ItemAObservar {
  operacao: Operacao;
  contexto: ContextoDaOperacao;
  item: Item | undefined;
  indice: number;
  invalidos: Violacao[] | undefined;
}

interface ItemObservado {
  observado: Observacao["objetos"][number];
  calculado: Objeto | undefined;
}

const INDICE_DO_ERRO_DA_OPERACAO_NO_OFICIAL = -1;
const CAMPO_DOS_ITENS = /^itens[[.]/;
const DE_UM_ITEM = /^itens\[(\d+)]\./;
const ITEM_NULO = "java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.";

export const receberObservada = (json: Json): Observada => conferir<Operacao>(formaOperacao, json);

function separarViolacoes(violacoes: Violacao[]): ViolacoesSeparadas {
  const globais = violacoes.filter((violacao) => !CAMPO_DOS_ITENS.test(violacao.caminho));
  const porItem = new Map<number, Violacao[]>();
  for (const violacao of violacoes) {
    const achado = DE_UM_ITEM.exec(violacao.caminho);
    if (!achado) continue;
    const indice = Number(achado[1]);
    const doItem = porItem.get(indice) ?? [];
    doItem.push({ ...violacao, caminho: violacao.caminho.slice(achado[0].length) });
    porItem.set(indice, doItem);
  }
  return { globais, porItem };
}

function prepararOuRecusar(tabelas: TabelasDoMotor, operacao: Operacao): ContextoDaOperacao {
  try {
    return prepararOperacao(tabelas, operacao);
  } catch (erro) {
    const detalhe = detalheDaExcecao(tabelas, erro, INDICE_DO_ERRO_DA_OPERACAO_NO_OFICIAL).erro;
    throw new ErroDeItens([detalhe], { cause: erro });
  }
}

function observarItem(tabelas: TabelasDoMotor, pedido: ItemAObservar): ItemObservado {
  const { operacao, contexto, item, indice, invalidos } = pedido;
  if (!item) throw new TypeError(ITEM_NULO);
  const nObj = item.numero ?? indice + 1;
  if (invalidos) {
    const erros = validacoes(invalidos, indice);
    return { observado: { nObj, estadoItem: "INCONSISTENCIA_ENTRADA", erros }, calculado: undefined };
  }
  let calculado: Objeto | undefined;
  try {
    calculado = { ...calcularObjeto(tabelas, operacao, item, contexto), nObj };
    const tribCalc = publicar<TributacaoDoItem>(calculado.tribCalc);
    const estadoItem = calculado.calculoSimulado ? "CALCULO_SIMULADO" : "CALCULADO";
    return { observado: { nObj, estadoItem, tribCalc }, calculado };
  } catch (falha) {
    const { erro, estado } = detalheDaExcecao(tabelas, falha, indice);
    return { observado: { nObj, estadoItem: estado, erros: [erro] }, calculado };
  }
}

export function observar(tabelas: TabelasDoMotor, { valor: operacao, violacoes }: Observada): Observacao {
  const { globais, porItem } = separarViolacoes(violacoes);
  if (globais.length) throw new ErroDeItens(validacoes(globais));
  const contexto = prepararOuRecusar(tabelas, operacao);
  const observados = operacao.itens.map((item, indice) =>
    observarItem(tabelas, { operacao, contexto, item, indice, invalidos: porItem.get(indice) }),
  );
  const calculados = observados.flatMap(({ calculado }) => (calculado ? [calculado] : []));
  const objetos = observados.map(({ observado }) => observado);
  objetos.sort((primeiro, segundo) => primeiro.nObj - segundo.nObj);
  const { oper, total } = montarRoc(calculados, cabecalho(tabelas, operacao, contexto.data));
  return { ...(oper && { oper }), objetos, ...(calculados.length ? { total } : {}) };
}
