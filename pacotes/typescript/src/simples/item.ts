import type { Decimal } from "../nucleo/decimal.js";
import { aliquotasDaLinha, aliquotasInformadas, resolucaoDe, type AliquotasDoItem } from "./aliquotas-do-item.js";
import { avaliarAtividade, codigoDeAtividade, motivoDeNaoCalculo, SEM_ATIVIDADE } from "./atividade-do-item.js";
import type { AtividadeDoItem } from "./atividade-do-item.js";
import { classificarItem, semTratamentoImplementado } from "./classificacao-do-item.js";
import { calcularTributos, semCalculo, type Insumo, type ParcelasDoItem } from "./conta.js";
import type { Item } from "./entrada.js";
import { ErrosDoItem, VALOR_DO_SELETIVO } from "./erros-do-item.js";
import type { LinhaReceita } from "./linhas.js";
import { criticarEstrutura, porClassificacao } from "./nomenclatura.js";
import type { ContextoDoSimples, Fonte } from "./preparo.js";
import { aparado, informado, semAusentes } from "./texto.js";
import type { ObjetoSimples, ResolucaoItem } from "./tipos.js";

export interface Processado {
  numero: number;
  objeto: ObjetoSimples;
  resolucao: ResolucaoItem | undefined;
  parcelas?: ParcelasDoItem;
}

interface DadosDoItem {
  baseCalculo: Decimal | undefined;
  seletivo: Decimal | undefined;
  receita: LinhaReceita | undefined;
}

interface Resolvido {
  atividade: AtividadeDoItem;
  aliquotas: AliquotasDoItem;
}

const BASE_DE_CALCULO = { campo: "baseCalculo", ausente: "VSN-001", invalido: "VSN-002" };

function comErros(numero: number, errosDoItem: ErrosDoItem, resolucao: ResolucaoItem | undefined): Processado {
  const { estado, erros } = errosDoItem;
  return { numero, objeto: { nObj: numero, estadoItem: estado, erros }, resolucao };
}

function naoImplementado(item: Item, codigo: string, fonte: Fonte, errosDoItem: ErrosDoItem): Processado {
  const { contexto, numero } = errosDoItem;
  errosDoItem.estado = "NAO_IMPLEMENTADO";
  const detalhe =
    `A classificação tributária '${codigo}' ainda não possui tratamento implementado no cálculo do ` +
    `Simples Nacional na data '${contexto.data}'. Essa funcionalidade está prevista no roadmap e será ` +
    "disponibilizada em versão futura.";
  errosDoItem.incluirNoCampo("VSN-027", "cClassTrib", detalhe);
  const cAtivSN = codigoDeAtividade(contexto, item.atividade) ?? null;
  const motivo = "ITEM_NAO_IMPLEMENTADO";
  const resolucao = fonte.tipo === "linha" ? resolucaoDe(item.numero, { cAtivSN, motivo }) : undefined;
  return comErros(numero, errosDoItem, resolucao);
}

function lerSeletivo(texto: string | undefined, errosDoItem: ErrosDoItem): Decimal | undefined {
  if (errosDoItem.contexto.admiteSeletivo) return errosDoItem.lerValor(texto, VALOR_DO_SELETIVO);
  errosDoItem.recusarSeletivo(texto);
  return undefined;
}

function lerDados(item: Item, errosDoItem: ErrosDoItem): DadosDoItem {
  const { contexto } = errosDoItem;
  const { tabelas, data, sigla } = contexto;
  const zerado = contexto.ncmZero && (item.ncm === "00" || item.ncm === "00000000");
  const codigos = { ncm: zerado ? undefined : item.ncm, nbs: item.nbs };
  const baseCalculo = errosDoItem.lerValor(item.baseCalculo, BASE_DE_CALCULO);
  const formada = errosDoItem.conferirNomenclatura(criticarEstrutura(tabelas, codigos, data));
  const seletivo = lerSeletivo(item.seletivo, errosDoItem);
  const classificado = classificarItem(contexto, item.classificacao, errosDoItem);
  if (classificado && formada && !errosDoItem.erros.length) {
    const { classificacao } = classificado;
    const falha = porClassificacao(tabelas, { ...codigos, sigla, classificacao, data });
    errosDoItem.conferirNomenclatura(falha);
  }
  return { baseCalculo, seletivo, receita: classificado?.receita };
}

function resolverAliquotas(
  item: Item,
  fonte: Fonte,
  receita: LinhaReceita | undefined,
  errosDoItem: ErrosDoItem,
): Resolvido {
  const { contexto } = errosDoItem;
  if (contexto.regime.inCalculaTributos !== true) return { atividade: SEM_ATIVIDADE, aliquotas: {} };
  const atividade = avaliarAtividade(contexto, item.atividade, receita, errosDoItem);
  const exigeCbs = !!atividade.linha && atividade.admissivel && receita?.inExigeAliquota === true;
  const exigeIbs = exigeCbs && contexto.regime.inGeraIbs === true;
  const pedido = { item, exigeCbs, exigeIbs, errosDoItem };
  if (fonte.tipo === "informadas") return { atividade, aliquotas: aliquotasInformadas(pedido) };
  if (fonte.tipo === "nenhuma") return { atividade, aliquotas: {} };
  const { doContribuinte, fatos } = fonte;
  return { atividade, aliquotas: aliquotasDaLinha({ ...pedido, atividade, doContribuinte, fatos }) };
}

function concluir(errosDoItem: ErrosDoItem, insumo: Insumo, { atividade, aliquotas }: Resolvido): Processado {
  const { contexto, numero } = errosDoItem;
  const motivoEstado =
    contexto.regime.inCalculaTributos === true
      ? motivoDeNaoCalculo(contexto, atividade)
      : contexto.catalogo.motivo("REGIME_SOMENTE_RECEITA");
  const { tribCalc, parcelas } = motivoEstado ? semCalculo(insumo) : calcularTributos(insumo);
  const estadoItem = motivoEstado ? "NAO_CALCULADO" : "CALCULADO";
  const objeto = semAusentes<ObjetoSimples>({ nObj: numero, estadoItem, motivoEstado, tribCalc });
  return { numero, objeto, resolucao: aliquotas.resolucao, parcelas };
}

export function processar(contexto: ContextoDoSimples, fonte: Fonte, item: Item, indice: number): Processado {
  const errosDoItem = new ErrosDoItem(contexto, indice, item.numero ?? indice + 1);
  const { numero } = errosDoItem;
  if (item.numero === undefined) {
    errosDoItem.incluirNoCampo("VSN-010", "numero", "O número do item é obrigatório.");
  }
  const lido = informado(item.classificacao);
  const codigo = lido === undefined ? undefined : aparado(lido);
  if (codigo !== undefined && semTratamentoImplementado(contexto, codigo)) {
    return naoImplementado(item, codigo, fonte, errosDoItem);
  }
  const { baseCalculo, seletivo, receita } = lerDados(item, errosDoItem);
  const resolvido = resolverAliquotas(item, fonte, receita, errosDoItem);
  const { pIbs, pCbs, resolucao } = resolvido.aliquotas;
  if (errosDoItem.erros.length) return comErros(numero, errosDoItem, resolucao);
  if (!receita || !baseCalculo) {
    errosDoItem.estado = "FALHA_TECNICA";
    errosDoItem.incluirNoPonteiro("VSN-999", errosDoItem.ponteiro(), "Falha no cálculo do item");
    return comErros(numero, errosDoItem, resolucao);
  }
  const { regime, compra, casas } = contexto;
  const insumo: Insumo = { regime, receita, baseCalculo, seletivo, pIbs, pCbs, compra, casas };
  return concluir(errosDoItem, insumo, resolvido);
}
