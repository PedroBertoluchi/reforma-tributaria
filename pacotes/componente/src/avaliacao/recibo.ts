import type { AliquotaVigente, GrupoIbsCbs, Roc } from "@bertoluchi/reforma-tributaria";
import { nomeDaVenda, type Guardado } from "../estado.js";
import { CLASSIFICACAO_COMUM, CST_COMUM, type Contexto, type Pedido } from "../motor.js";
import { dataBr } from "../datas.js";
import { centavos, falar, moedaBr, percentualBr, somar } from "../numeros.js";
import { TITULO_DO_RECIBO } from "../textos.js";
import type { Resumo } from "../tipos-publicos.js";
import { chaveDoTributo } from "./aliquotas.js";
import { contextoDaVenda, type Cena } from "./cena.js";
import { contasPassoAPasso } from "./contas.js";
import { memoriaDeCalculo, type LinhaDaMemoria } from "./memoria.js";
import { fraseDoSimples, notasDaData, resumoDoSimples, type Nota } from "./observacoes.js";
import { respostaEscolhida } from "./perguntas.js";
import { resumir } from "./resumo.js";

export interface Conta {
  contexto: Contexto;
  pedidos: Pedido[];
  doItem: Pedido | null;
  atual: Guardado | null;
  entrada: object;
  saida: Roc;
  base: string;
  resumo: Resumo;
  comValor: boolean;
}

export interface Ressalvas {
  alertas: string[];
  notasDoSeletivo: Nota[];
  leiDoSeletivo: string;
  vigentes: AliquotaVigente[];
}

export interface Parte {
  nome: string;
  aliquota: string;
  valor: string;
  lei?: string;
}

const NOMES_DAS_PARTES = {
  cbs: "CBS (federal)",
  ibsEstadual: "IBS do estado",
  ibsMunicipal: "IBS do município",
};

export interface Recibo {
  simulacao: boolean;
  titulo: string;
  total: string | null;
  valores: { daVenda: string; comImpostos: string } | null;
  percentual: string;
  isento: boolean;
  simples: string | null;
  partes: Parte[];
  baseDosTributos: string | null;
  semReducao: string | null;
  alertas: string[];
  notas: Nota[];
  memoria: LinhaDaMemoria[];
  textoParaCopiar: string | null;
  exportacao: { entrada: object; saida: Roc } | null;
  anuncio: string;
}

const SELETIVO = "Imposto Seletivo";

type Grupo = GrupoIbsCbs["gCBS"] | GrupoIbsCbs["gIBSUF"] | GrupoIbsCbs["gIBSMun"];

function aliquotaNominal(grupo: NonNullable<Grupo>): string {
  if ("pCBS" in grupo) return grupo.pCBS;
  return "pIBSUF" in grupo ? grupo.pIBSUF : grupo.pIBSMun;
}

function aliquotaEfetiva(grupo: Grupo): string {
  if (!grupo) return "";
  return percentualBr(grupo.gRed?.pAliqEfet ?? aliquotaNominal(grupo));
}

function partesDoImposto({ saida, pedidos, resumo }: Conta, leiDoSeletivo: string): Parte[] {
  const varios = pedidos.length > 1;
  const tributos = saida.objetos[saida.objetos.length - 1]!.tribCalc;
  const grupo = tributos.IBSCBS?.gIBSCBS;
  const parte = (nome: string, aliquota: string, valor: string): Parte => ({
    nome,
    aliquota: varios ? "" : aliquota,
    valor: moedaBr(valor),
  });
  const partes = [
    parte(NOMES_DAS_PARTES.cbs, aliquotaEfetiva(grupo?.gCBS), resumo.cbs),
    parte(NOMES_DAS_PARTES.ibsEstadual, aliquotaEfetiva(grupo?.gIBSUF), resumo.ibsEstado),
    parte(NOMES_DAS_PARTES.ibsMunicipal, aliquotaEfetiva(grupo?.gIBSMun), resumo.ibsMunicipio),
  ];
  if (tributos.IS || centavos(resumo.seletivo) > 0n) {
    const percentual = tributos.IS?.pIS !== undefined ? percentualBr(tributos.IS.pIS) : "";
    const lei = varios ? "" : leiDoSeletivo;
    partes.unshift({ ...parte(SELETIVO, percentual, resumo.seletivo), ...(lei ? { lei } : {}) });
  }
  return partes;
}

function baseDosTributos({ saida, pedidos, resumo, comValor }: Conta): string | null {
  const comBase = saida.objetos.flatMap(({ tribCalc }, posicao) => {
    const base = tribCalc.IBSCBS?.gIBSCBS?.vBC;
    return base === undefined ? [] : [{ base, valor: pedidos[posicao]!.valor }];
  });
  const base = somar(...comBase.map((item) => item.base));
  const valores = somar(...comBase.map((item) => item.valor));
  if (!comValor || base === valores) return null;
  const comSeletivo = centavos(resumo.seletivo) > 0n && base === somar(valores, resumo.seletivo);
  const origem = comSeletivo ? " (venda + " + SELETIVO + ")" : "";
  return "CBS e IBS calculados sobre " + moedaBr(base) + origem;
}

export function partesEmBranco(cena: Cena): Parte[] {
  const { uf, municipio } = contextoDaVenda(cena);
  return cena.motor.aliquotasVigentes(cena.data, uf, municipio).map((vigente) => ({
    nome: NOMES_DAS_PARTES[chaveDoTributo(vigente.tributo)],
    aliquota: vigente.origem === "indefinida" ? "" : percentualBr(vigente.valor),
    valor: "",
  }));
}

function fraseSemReducao({ motor }: Cena, conta: Conta): string | null {
  const { contexto, pedidos, doItem, base, resumo, comValor } = conta;
  if (!doItem || doItem.cClassTrib === CLASSIFICACAO_COMUM || pedidos.length > 1) return null;
  const valor = pedidos[0]!.valor;
  const cheio = { ...doItem, cClassTrib: CLASSIFICACAO_COMUM, cst: CST_COMUM, regular: undefined, valor };
  const resultado = motor.rodar(contexto, [cheio]);
  if (!resultado.ok) return null;
  const semReducao = resumir(resultado.saida, base, false);
  if (centavos(semReducao.total) <= centavos(resumo.total)) return null;
  const seriam = comValor ? moedaBr(semReducao.total) : percentualBr(semReducao.percentual) + " do valor";
  return "Sem essa redução seriam " + seriam + ".";
}

function percentualDoTotal({ total, percentual }: Resumo): string {
  const arredondouParaZero = centavos(total) > 0n && centavos(percentual) === 0n;
  return arredondouParaZero ? "menos de 0,01%" : percentualBr(percentual);
}

function textoParaCopiar(cena: Cena, conta: Conta, partes: Parte[]): string {
  const { venda, motor, data } = cena;
  const { atual, base, resumo } = conta;
  const itens = venda.guardados.length ? [...venda.guardados, ...(atual ? [atual] : [])] : [];
  const varios = itens.length > 1;
  const daTela = venda.item ? nomeDaVenda(venda.item) : "Venda";
  const titulo = varios ? "Venda com " + itens.length + " itens" : (itens[0]?.nome ?? daTela);
  const porItem = varios ? itens.map((item) => item.nome + ": " + moedaBr(item.pedido.valor)) : [];
  const resposta = !itens.length && venda.item ? respostaEscolhida(motor, venda.item) : "";
  const porTributo = partes.map(({ nome, aliquota, valor }) => nome + (aliquota ? " " + aliquota : "") + ": " + valor);
  return [
    titulo + " em " + dataBr(data) + (resumo.simulacao ? " (simulação)" : ""),
    ...(resposta ? [resposta] : []),
    ...porItem,
    "Valor: " + moedaBr(base),
    ...porTributo,
    "Imposto: " + moedaBr(resumo.total) + " (" + percentualDoTotal(resumo) + ")",
    "Valor com esses impostos: " + moedaBr(somar(base, resumo.total)),
  ].join("\n");
}

function memoriaDoRecibo(cena: Cena, { contexto, pedidos, saida, comValor }: Conta): LinhaDaMemoria[] {
  if (cena.venda.completo) return memoriaDeCalculo(cena, contexto, pedidos, saida);
  return comValor ? contasPassoAPasso(saida, pedidos) : [];
}

export function montarRecibo(cena: Cena, conta: Conta, ressalvas: Ressalvas): Recibo {
  const { venda, data } = cena;
  const { pedidos, entrada, saida, base, resumo, comValor } = conta;
  const varios = pedidos.length > 1;
  const partes = partesDoImposto(conta, ressalvas.leiDoSeletivo);
  const percentual = percentualDoTotal(resumo);
  const temSeletivo = partes.some((parte) => parte.nome === SELETIVO);
  const isento = centavos(resumo.total) === 0n;
  const doSimples = { texto: fraseDoSimples(data, temSeletivo) };
  return {
    simulacao: resumo.simulacao,
    titulo: varios ? TITULO_DO_RECIBO + " (" + pedidos.length + " itens)" : TITULO_DO_RECIBO,
    total: comValor ? moedaBr(resumo.total) : null,
    valores: comValor ? { daVenda: moedaBr(base), comImpostos: moedaBr(somar(base, resumo.total)) } : null,
    percentual,
    isento,
    simples: isento ? null : resumoDoSimples(data, temSeletivo),
    partes,
    baseDosTributos: baseDosTributos(conta),
    semReducao: fraseSemReducao(cena, conta),
    alertas: ressalvas.alertas,
    notas: [...notasDaData(cena, ressalvas.vigentes), ...ressalvas.notasDoSeletivo, doSimples],
    memoria: memoriaDoRecibo(cena, conta),
    textoParaCopiar: comValor ? textoParaCopiar(cena, conta, partes) : null,
    exportacao: comValor && venda.completo ? { entrada, saida } : null,
    anuncio: comValor ? TITULO_DO_RECIBO + ": " + falar(resumo.total) : "Imposto: " + percentual + " do valor",
  };
}
