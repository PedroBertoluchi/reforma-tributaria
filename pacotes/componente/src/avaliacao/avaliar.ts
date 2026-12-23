import { ErroDeCalculo } from "@bertoluchi/reforma-tributaria";
import {
  nomeDaVenda,
  temOpcionaisForaDoLink,
  type Guardado,
  type Item,
  type Resolvido,
  type Venda,
} from "../estado.js";
import { COBRANCA, type Contexto, type Motor, type Pedido } from "../motor.js";
import { ANO_DO_IBS_POR_LOCAL, dataCalculavel, INICIO_DA_CBS } from "../datas.js";
import { centavos, lerValor, nomearCodigo, somar } from "../numeros.js";
import { diaPorExtenso } from "../textos.js";
import type { DetalheCalculo } from "../tipos-publicos.js";
import { avaliarAliquotas, type AliquotasDaData, type QuadroDeAliquotas } from "./aliquotas.js";
import { contextoDaVenda, prepararCena, type Cena } from "./cena.js";
import { detalhar, type QuadroDetalhes } from "./detalhes.js";
import { traduzirErro, traduzirExcecao, type Traducao } from "./erros.js";
import { quadroDoFormulario, type QuadroDoFormulario } from "./formulario.js";
import { avaliarGuardados, itensDaVenda, type GuardadosAvaliados, type ItensDaVenda } from "./guardados.js";
import { avaliarItem, VALOR_DE_REFERENCIA, type ItemAvaliado } from "./item.js";
import { avisoDoItem, ehCombustivelPopular, notaDaCobranca, type Nota } from "./observacoes.js";
import { faixaDoTratamento, type Faixa } from "./perguntas.js";
import { montarRecibo, partesEmBranco, type Conta, type Parte, type Recibo } from "./recibo.js";
import { resumir, resumoVazio, semCalculo } from "./resumo.js";
import type { CampoDoSeletivo } from "./seletivo.js";
import { cstMonofasico, resolverTratamento, type Resolucao } from "./tratamento.js";
import { CAMPOS_OPCIONAIS, type CampoValidado, type Erros } from "./validacao.js";

const COMBUSTIVEL_SEM_CONTA =
  "Combustível paga CBS e IBS por litro ou por quilo, com valor fixado pelo governo (LC 214/2025, arts. 172 a 174). " +
  "Esta calculadora não faz essa conta.";
const COMBUSTIVEL_NA_LISTA = "Tire o combustível da lista para ver o resto da conta. " + COMBUSTIVEL_SEM_CONTA;

interface Percentual {
  chave: CampoValidado;
  complemento: string;
}

const PERCENTUAL_DO_SELETIVO: Percentual = { chave: "taxaSeletivo", complemento: "do Imposto Seletivo" };

export interface Paineis {
  formulario: QuadroDoFormulario;
  nomenclatura: string;
  resolvido: Resolvido;
  tratamento: { faixa: Faixa; alerta: string } | null;
  detalhes: QuadroDetalhes | null;
  seletivo: CampoDoSeletivo | null;
  aliquotas: QuadroDeAliquotas | null;
  erros: Erros;
  itens: ItensDaVenda;
  itemAtual: Guardado | null;
  abrirOpcionais: boolean;
  detalhe: DetalheCalculo;
}

export interface AvisoDaCobranca {
  nota: Nota;
  botao: string;
}

export interface Pendencia {
  tipo: "pendente";
  mensagem: string;
  cobranca: AvisoDaCobranca | null;
  preencher: CampoValidado | null;
}

export type Avaliacao = Paineis &
  (
    | { tipo: "vazia"; mensagem: string; partes: Parte[] }
    | Pendencia
    | { tipo: "perguntando" }
    | { tipo: "calculada"; recibo: Recibo }
    | { tipo: "recusada"; erro: Traducao; defeito: unknown }
  );

interface Escolhido {
  item: Item;
  resolucao: Resolucao;
}

interface Partes {
  contexto: Contexto;
  doItem: ItemAvaliado | null;
  guardados: GuardadosAvaliados;
  aliquotas: AliquotasDaData;
}

const pendente = (
  paineis: Paineis,
  mensagem: string,
  saida: Partial<Pick<Pendencia, "cobranca" | "preencher">> = {},
): Avaliacao => ({ ...paineis, tipo: "pendente", mensagem, cobranca: null, preencher: null, ...saida });

function paineisSemConta(cena: Cena): Paineis {
  return {
    formulario: quadroDoFormulario(cena),
    nomenclatura: "",
    resolvido: { codigo: "", tratamento: "", quantidade: "" },
    tratamento: null,
    detalhes: null,
    seletivo: null,
    aliquotas: null,
    erros: cena.erros,
    itens: itensDaVenda(cena, new Set()),
    itemAtual: null,
    abrirOpcionais: false,
    detalhe: semCalculo(),
  };
}

function comTratamento(paineis: Paineis, cena: Cena, escolhido: Escolhido | null): Paineis {
  const resolucao = escolhido?.resolucao ?? null;
  const resolvido = {
    codigo: resolucao?.codigo ?? "",
    tratamento: resolucao?.cClassTrib ?? "",
    quantidade: "",
  };
  const tratamento = escolhido && {
    faixa: faixaDoTratamento(cena, escolhido.item, escolhido.resolucao),
    alerta: avisoDoItem(escolhido.item.nome, escolhido.resolucao.codigo),
  };
  return {
    ...paineis,
    nomenclatura: nomearCodigo(cena.venda.item?.tipo ?? null, resolvido.codigo),
    resolvido,
    tratamento,
    detalhes: detalhar(cena, resolucao),
  };
}

function semNadaParaContar(cena: Cena, paineis: Paineis, resolucao: Resolucao | null): Avaliacao | null {
  const { venda, data } = cena;
  if (data >= INICIO_DA_CBS && data < COBRANCA.inicio) {
    const botao = "Ver a partir de " + diaPorExtenso(COBRANCA.inicio);
    return pendente(paineis, COBRANCA.antes, { cobranca: { nota: notaDaCobranca(), botao } });
  }
  if (!resolucao && !venda.guardados.length) {
    const mensagem = venda.valor.texto
      ? "Falta escolher na lista o que você vende."
      : "Diga o que você vende e por quanto.";
    return { ...paineis, tipo: "vazia", mensagem, partes: partesEmBranco(cena) };
  }
  if (resolucao?.perguntar) return { ...paineis, tipo: "perguntando" };
  return null;
}

function semContaDeCombustivel(cena: Cena, paineis: Paineis, resolucao: Resolucao | null): Avaliacao | null {
  if (cena.venda.completo) return null;
  if (ehCombustivelPopular(resolucao?.codigo ?? "")) {
    const resolvido = { ...paineis.resolvido, tratamento: "" };
    return pendente({ ...paineis, resolvido, tratamento: null }, COMBUSTIVEL_SEM_CONTA);
  }
  const naLista = cena.venda.guardados.some(({ pedido }) => ehCombustivelPopular(pedido.codigo));
  return naLista ? pendente(paineis, COMBUSTIVEL_NA_LISTA) : null;
}

function pedidoDosPercentuais(faltantes: Percentual[]): string {
  const nomes = faltantes.map((percentual) => percentual.complemento);
  const ultimo = nomes.pop()!;
  if (!nomes.length) return "Falta o percentual " + ultimo + ".";
  return "Faltam os percentuais " + nomes.join(", ") + " e " + ultimo + ".";
}

function semPercentual(paineis: Paineis, { doItem, aliquotas }: Partes): Avaliacao | null {
  const doSeletivo = doItem?.faltaSeletivo ? [PERCENTUAL_DO_SELETIVO] : [];
  const faltantes = [...doSeletivo, ...aliquotas.faltantes];
  const [primeiro] = faltantes;
  return primeiro ? pendente(paineis, pedidoDosPercentuais(faltantes), { preencher: primeiro.chave }) : null;
}

function itensSemTaxa(nomes: string[]): string {
  const verbo = nomes.length > 1 ? " pagam" : " paga";
  const falta = " Imposto Seletivo e esta data não tem alíquota conhecida.";
  return nomes.join(", ") + verbo + falta + " Informe na lista de itens ou remova o item.";
}

function oQueFalta(cena: Cena, paineis: Paineis, partes: Partes): Avaliacao | null {
  const { venda, ano, erros } = cena;
  const { doItem, guardados, aliquotas } = partes;
  if (doItem?.invalido || guardados.invalido || aliquotas.invalidas) {
    const abrirOpcionais = venda.completo && CAMPOS_OPCIONAIS.some((campo) => erros.has(campo));
    return pendente({ ...paineis, abrirOpcionais }, "Corrija o campo marcado para ver o resultado.");
  }
  const percentual = semPercentual(paineis, partes);
  if (percentual) return percentual;
  if (ano >= ANO_DO_IBS_POR_LOCAL && !venda.municipio && aliquotas.dependeDoLocal) {
    return pendente(paineis, "Escolha o estado e o município: a partir de 2029 o IBS varia por local.");
  }
  return guardados.semTaxa.length ? pendente(paineis, itensSemTaxa(guardados.semTaxa)) : null;
}

function pedidoDeReferencia({ pedido }: ItemAvaliado): Pedido {
  const seletivo = pedido.seletivo && { ...pedido.seletivo, base: VALOR_DE_REFERENCIA };
  return { ...pedido, valor: VALOR_DE_REFERENCIA, ...(seletivo ? { seletivo } : {}) };
}

function fecharConta(cena: Cena, paineis: Paineis, partes: Partes): Avaliacao {
  const { venda, motor } = cena;
  const { contexto, doItem, guardados, aliquotas } = partes;
  const valor = lerValor(venda.valor.texto);
  const temValor = valor !== null && centavos(valor) > 0n;
  const incluido = doItem && (temValor || !guardados.pedidos.length) ? doItem : null;
  const pedidos = [...guardados.pedidos];
  if (incluido) pedidos.push(temValor ? incluido.pedido : pedidoDeReferencia(incluido));
  const calculo = motor.rodar(contexto, pedidos);
  if (!calculo.ok) {
    const abrirOpcionais = /tributacao-regular|quantidade/.test(calculo.tipo + calculo.detalhe);
    const erro = traduzirErro(calculo.tipo, calculo.detalhe);
    return { ...paineis, abrirOpcionais, tipo: "recusada", erro, defeito: null };
  }
  const atual =
    doItem && temValor ? { nome: nomeDaVenda(venda.item!), pedido: doItem.semSeletivo, ajustes: doItem.ajustes } : null;
  const simulacao = Boolean(incluido?.simulacao) || aliquotas.editadas || guardados.simulacao;
  const base = somar(...pedidos.map((pedido) => pedido.valor));
  const conta: Conta = {
    contexto,
    pedidos,
    doItem: incluido?.pedido ?? null,
    atual,
    entrada: calculo.entrada,
    saida: calculo.saida,
    base,
    resumo: resumir(calculo.saida, base, simulacao),
    comValor: temValor || venda.guardados.length > 0,
  };
  const recibo = montarRecibo(cena, conta, {
    alertas: incluido?.alertas ?? [],
    notasDoSeletivo: incluido?.notas ?? [],
    leiDoSeletivo: incluido?.leiDoSeletivo ?? "",
    vigentes: aliquotas.vigentes,
  });
  return { ...paineis, itemAtual: atual, detalhe: detalheDoCalculo(conta), tipo: "calculada", recibo };
}

function detalheDoCalculo({ comValor, entrada, saida, resumo }: Conta): DetalheCalculo {
  if (comValor) return { entrada, saida, resumo };
  const { percentual, simulacao } = resumo;
  return { entrada: null, saida: null, resumo: { ...resumoVazio(), percentual, simulacao } };
}

function calcular(cena: Cena, paineis: Paineis, escolhido: Escolhido | null): Avaliacao {
  const contexto = contextoDaVenda(cena);
  const doItem = escolhido ? avaliarItem(cena, contexto, escolhido.item, escolhido.resolucao) : null;
  const guardados = avaliarGuardados(cena, contexto);
  const aliquotas = avaliarAliquotas(cena, contexto.uf, contexto.municipio);
  if (aliquotas.nominais) contexto.nominais = aliquotas.nominais;
  const partes: Partes = { contexto, doItem, guardados, aliquotas };
  const comCampos: Paineis = {
    ...paineis,
    resolvido: { ...paineis.resolvido, quantidade: doItem?.quantidade ?? "" },
    seletivo: doItem?.campo ?? null,
    aliquotas: aliquotas.quadro,
    itens: itensDaVenda(cena, guardados.pedemTaxa),
  };
  return oQueFalta(cena, comCampos, partes) ?? fecharConta(cena, comCampos, partes);
}

function avaliarCena(cena: Cena, paineis: Paineis): Avaliacao {
  const { venda, data } = cena;
  if (!dataCalculavel(data)) {
    const mensagem = data ? "Escolha uma data a partir de 01/01/2026." : "Informe a data da venda.";
    return pendente({ ...paineis, detalhes: detalhar(cena, null) }, mensagem);
  }
  const escolhido = venda.item && { item: venda.item, resolucao: resolverTratamento(cena, venda.item) };
  const tratados = comTratamento(paineis, cena, escolhido);
  const resolucao = escolhido?.resolucao ?? null;
  return (
    semContaDeCombustivel(cena, tratados, resolucao) ??
    semNadaParaContar(cena, tratados, resolucao) ??
    calcular(cena, tratados, escolhido)
  );
}

/** Decide o que a calculadora mostra para a venda. Não toca no DOM; `hoje` vem como AAAA-MM-DD. */
export function avaliar(venda: Venda, motor: Motor, hoje: string): Avaliacao {
  const cena = prepararCena(venda, motor, hoje);
  const paineis = paineisSemConta(cena);
  try {
    return avaliarCena(cena, paineis);
  } catch (falha) {
    const erro = traduzirExcecao(falha, venda.item?.tipo ?? null);
    const defeito = falha instanceof ErroDeCalculo ? null : falha;
    return { ...paineis, tipo: "recusada", erro, defeito };
  }
}

/** Diz se tudo o que muda a conta está em `EstadoCalculadora`, e portanto cabe num link. */
export function cabeNoLink(venda: Venda, tratamento: string, motor: Motor, data: string): boolean {
  if (venda.guardados.length) return false;
  if (!venda.completo) return true;
  if (temOpcionaisForaDoLink(venda)) return false;
  return !tratamento || !cstMonofasico(motor, motor.cst(tratamento, data), data);
}
