import { formaOperacao, type Item, type Operacao } from "../calculo/formas.js";
import { cabecalho, calcularObjeto, montarRoc, prepararOperacao, type Objeto } from "../calculo/regime-geral.js";
import { conferir, type Violacao } from "../nucleo/entrada.js";
import type { Json } from "../nucleo/json.js";
import type { Base } from "../nucleo/tabelas.js";
import type { EstadoItem } from "./codigos.js";
import { ErroDeItens, excecao, validacoes, type Detalhe } from "./erros.js";

export interface Observada {
  valor: Operacao;
  violacoes: Violacao[];
}

export interface ObjetoObservado {
  nObj: number;
  estadoItem: EstadoItem;
  tribCalc?: unknown;
  erros?: Detalhe[];
}

export interface SaidaObservabilidade {
  oper?: unknown;
  objetos: ObjetoObservado[];
  total?: unknown;
}

type Roc = { oper?: unknown; objetos: { tribCalc: unknown }[]; total: unknown };

const DE_ITEM = /^itens\[(\d+)]\./;

export const receberObservada = (json: Json): Observada => conferir<Operacao>(formaOperacao, json);

export function observar(b: Base, { valor: op, violacoes }: Observada): SaidaObservabilidade {
  const globais = violacoes.filter((v) => !v.caminho.startsWith("itens[") && !v.caminho.startsWith("itens."));
  if (globais.length) throw new ErroDeItens(validacoes(globais));

  const doItem = new Map<number, Violacao[]>();
  for (const v of violacoes) {
    const m = DE_ITEM.exec(v.caminho);
    if (!m) continue;
    const indice = Number(m[1]);
    const lista = doItem.get(indice) ?? [];
    lista.push({ ...v, caminho: v.caminho.slice(m[0].length) });
    doItem.set(indice, lista);
  }

  const local: Operacao = { ...op, itens: [] };
  let ctx: ReturnType<typeof prepararOperacao>;
  try {
    ctx = prepararOperacao(b, local);
  } catch (e) {
    throw new ErroDeItens([excecao(b, e, -1).erro]);
  }
  const operacao: Operacao = local.uf === undefined ? op : { ...op, uf: local.uf };

  const calculados: Objeto[] = [];
  const objetos = operacao.itens.map((item: Item | undefined, indice): ObjetoObservado => {
    if (!item) throw new TypeError("java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.");
    const nObj = item.numero ?? indice + 1;
    const invalidos = doItem.get(indice);
    if (invalidos) return { nObj, estadoItem: "INCONSISTENCIA_ENTRADA", erros: validacoes(invalidos, indice) };
    try {
      const objeto = { ...calcularObjeto(b, operacao, item, ctx), nObj };
      calculados.push(objeto);
      const [publicado] = (montarRoc([objeto], undefined) as Roc).objetos;
      return { nObj, estadoItem: item.aliquotasNominais === undefined ? "CALCULADO" : "CALCULO_SIMULADO", tribCalc: publicado!.tribCalc };
    } catch (e) {
      const { erro, estado } = excecao(b, e, indice);
      return { nObj, estadoItem: estado, erros: [erro] };
    }
  });
  objetos.sort((x, y) => x.nObj - y.nObj);

  const oper = cabecalho(b, operacao, ctx.data);
  const roc = montarRoc(calculados, oper) as Roc;
  return { ...(oper ? { oper: roc.oper } : {}), objetos, ...(calculados.length ? { total: roc.total } : {}) };
}
