import { Decimal } from "../nucleo/decimal.js";
import { aliquota, moeda, moedaBr, percentualBr } from "../nucleo/formato.js";
import type { Linha } from "../nucleo/tabelas.js";
import { coluna } from "./catalogo.js";
import { semAusentes } from "./texto.js";
import type { TotalSimples, TributacaoSimples } from "./tipos.js";

export interface Compra {
  ente: number;
  fator: Decimal;
}

export interface Insumo {
  regime: Linha;
  receita: Linha;
  baseCalculo: Decimal;
  seletivo: Decimal | undefined;
  pIbs: Decimal | undefined;
  pCbs: Decimal | undefined;
  compra: Compra | undefined;
  casas: number | undefined;
}

type Destinos = [devido: Decimal, pendente: Decimal];

export interface Tributos {
  vRbsn: Decimal;
  vBc?: Decimal;
  ibs?: Destinos | undefined;
  cbs?: Destinos;
  seletivo?: Decimal | undefined;
}

function receitaBruta(i: Insumo): Decimal {
  if (i.receita["inCompoeReceita"] !== true) return Decimal.ZERO;
  const seletivo = i.receita["inIsCompoeReceita"] === true ? i.seletivo : undefined;
  return (seletivo ? i.baseCalculo.mais(seletivo) : i.baseCalculo).comEscala(2);
}

function aliquotas(i: Insumo): [Decimal | undefined, Decimal | undefined] {
  let { pIbs, pCbs } = i;
  if (i.compra && (pIbs || pCbs)) {
    const ibs = pIbs ?? Decimal.ZERO;
    const cbs = pCbs ?? Decimal.ZERO;
    if (i.compra.ente === 1) {
      pIbs = Decimal.ZERO;
      pCbs = cbs.mais(ibs);
    } else {
      pIbs = ibs.mais(i.compra.fator.vezes(cbs));
      pCbs = Decimal.UM.menos(i.compra.fator).vezes(cbs);
    }
  }
  const arredondar = (a: Decimal | undefined): Decimal | undefined => (a && i.casas !== undefined ? a.comEscala(i.casas) : a);
  return [arredondar(pIbs), arredondar(pCbs)];
}

function repartir(regime: Linha, valor: Decimal, pendente: boolean): Destinos {
  const destino = coluna(regime, pendente ? "destinoPendenteSuspenso" : "destinoDevido");
  if (destino === "DEVIDO") return [valor, Decimal.ZERO];
  return destino === "PENDENTE_SUSPENSO" ? [Decimal.ZERO, valor] : [Decimal.ZERO, Decimal.ZERO];
}

function memoria(descricao: string, vRbsn: Decimal, vBc: Decimal, percentual: Decimal | undefined, [devido, pendente]: Destinos): string {
  return `Receita bruta do Simples Nacional de R$ ${moedaBr(vRbsn)} (${descricao}). A base de cálculo utilizada é de R$ ${moedaBr(vBc)}, com alíquota efetiva de ${percentualBr(percentual)}%. Valor devido de R$ ${moedaBr(devido)} e pendente/suspenso de R$ ${moedaBr(pendente)}.`;
}

const inicio = (receita: Linha, vRbsn: Decimal) => ({ vRBSNitem: moeda(vRbsn), tpRBSN: Number(receita["cd"]), tpRBSNDescricao: coluna(receita, "descricao") });

export function semCalculo(i: Insumo): [TributacaoSimples, Tributos] {
  const vRbsn = receitaBruta(i);
  return [inicio(i.receita, vRbsn), { vRbsn }];
}

export function calcularTributos(i: Insumo): [TributacaoSimples, Tributos] {
  const vRbsn = receitaBruta(i);
  const [pIbs, pCbs] = aliquotas(i);
  const fator = Decimal.de(coluna(i.receita, "fatorReceita") || "0");
  const pendente = i.receita["inPendenteSuspenso"] === true;
  const proporcional = vRbsn.vezes(fator);
  const vBc = proporcional.comEscala(2);
  const tributo = (p: Decimal | undefined): Decimal => (p && fator.sinal() !== 0 ? proporcional.vezes(p.pontoEsquerda(2)) : Decimal.ZERO).comEscala(2);
  const geraIbs = i.regime["inGeraIbs"] === true;
  const ibs = geraIbs ? repartir(i.regime, tributo(pIbs), pendente) : undefined;
  const cbs = repartir(i.regime, tributo(pCbs), pendente);
  const seletivo = i.seletivo;
  const total = [ibs?.[0], seletivo].reduce<Decimal>((soma, v) => (v ? soma.mais(v) : soma), cbs[0]);
  const descricao = coluna(i.receita, "descricao");
  const saida = semAusentes<TributacaoSimples>({
    ...inicio(i.receita, vRbsn),
    vBC: moeda(vBc),
    pIBSSN: geraIbs && pIbs ? aliquota(pIbs) : undefined,
    vIBSSN: ibs && moeda(ibs[0]),
    vIBSPendSusp: ibs && moeda(ibs[1]),
    pCBSSN: pCbs && aliquota(pCbs),
    vCBSSN: moeda(cbs[0]),
    vCBSPendSusp: moeda(cbs[1]),
    IS: seletivo && { valor: moeda(seletivo) },
    totalItem: moeda(total),
    memoriaCalculo: semAusentes<NonNullable<TributacaoSimples["memoriaCalculo"]>>({
      cbs: memoria(descricao, vRbsn, vBc, pCbs, cbs),
      ibs: ibs && memoria(descricao, vRbsn, vBc, pIbs, ibs),
    }),
  });
  return [saida, { vRbsn, vBc, ibs, cbs, seletivo }];
}

function somar(valores: (Decimal | undefined)[]): Decimal | undefined {
  return valores.reduce<Decimal | undefined>((soma, v) => (v ? (soma ? soma.mais(v) : v) : soma), undefined);
}

export function totalizar(itens: Tributos[]): TotalSimples | undefined {
  if (!itens.length) return undefined;
  const ibs = somar(itens.map((t) => t.ibs?.[0]));
  const cbs = somar(itens.map((t) => t.cbs?.[0]));
  const seletivo = somar(itens.map((t) => t.seletivo));
  const emMoeda = (v: Decimal | undefined): string | undefined => v && moeda(v);
  return semAusentes<TotalSimples>({
    vRBSNtot: emMoeda(somar(itens.map((t) => t.vRbsn))),
    vBC: emMoeda(somar(itens.map((t) => t.vBc))),
    vIBSSNtot: emMoeda(ibs),
    vIBSSNtotPendSusp: emMoeda(somar(itens.map((t) => t.ibs?.[1]))),
    vCBSSNtot: emMoeda(cbs),
    vCBSSNtotPendSusp: emMoeda(somar(itens.map((t) => t.cbs?.[1]))),
    totalIs: emMoeda(seletivo),
    totalTributos: emMoeda(somar([ibs, cbs, seletivo])),
  });
}
