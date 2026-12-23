import { Decimal } from "../nucleo/decimal.js";
import { aliquota, moeda, moedaBr, percentualBr } from "../nucleo/formato.js";
import type { ParDeAliquota } from "./aliquotas.js";
import type { LinhaReceita, LinhaRegime } from "./linhas.js";
import { semAusentes } from "./texto.js";
import type { TotalSimples, TributacaoSimples } from "./tipos.js";

export interface Compra {
  ente: number;
  fator: Decimal;
}

export interface Insumo {
  regime: LinhaRegime;
  receita: LinhaReceita;
  baseCalculo: Decimal;
  seletivo: Decimal | undefined;
  pIbs: Decimal | undefined;
  pCbs: Decimal | undefined;
  compra: Compra | undefined;
  casas: number | undefined;
}

export interface ValorRepartido {
  devido: Decimal;
  pendente: Decimal;
}

export interface ParcelasDoItem {
  vRbsn: Decimal;
  vBc?: Decimal;
  ibs?: ValorRepartido | undefined;
  cbs?: ValorRepartido;
  seletivo?: Decimal | undefined;
}

export interface ResultadoDoItem {
  tribCalc: TributacaoSimples;
  parcelas: ParcelasDoItem;
}

interface BaseDaMemoria {
  descricao: string;
  vRbsn: Decimal;
  vBc: Decimal;
}

function receitaBruta({ receita, baseCalculo, seletivo }: Insumo): Decimal {
  if (receita.inCompoeReceita !== true) return Decimal.ZERO;
  const somado = receita.inIsCompoeReceita === true ? seletivo : undefined;
  return (somado ? baseCalculo.mais(somado) : baseCalculo).comEscala(2);
}

function comCompraGovernamental({ pIbs, pCbs, compra }: Insumo): ParDeAliquota {
  if (!compra || !(pIbs || pCbs)) return { pIbs, pCbs };
  const ibs = pIbs ?? Decimal.ZERO;
  const cbs = pCbs ?? Decimal.ZERO;
  if (compra.ente === 1) return { pIbs: Decimal.ZERO, pCbs: cbs.mais(ibs) };
  return { pIbs: ibs.mais(compra.fator.vezes(cbs)), pCbs: Decimal.UM.menos(compra.fator).vezes(cbs) };
}

function aliquotasDaOperacao(insumo: Insumo): ParDeAliquota {
  const { casas } = insumo;
  const arredondar = (valor: Decimal | undefined): Decimal | undefined =>
    valor && casas !== undefined ? valor.comEscala(casas) : valor;
  const { pIbs, pCbs } = comCompraGovernamental(insumo);
  return { pIbs: arredondar(pIbs), pCbs: arredondar(pCbs) };
}

function repartir(regime: LinhaRegime, valor: Decimal, pendente: boolean): ValorRepartido {
  const destino = pendente ? regime.destinoPendenteSuspenso : regime.destinoDevido;
  if (destino === "DEVIDO") return { devido: valor, pendente: Decimal.ZERO };
  if (destino === "PENDENTE_SUSPENSO") return { devido: Decimal.ZERO, pendente: valor };
  return { devido: Decimal.ZERO, pendente: Decimal.ZERO };
}

function memoria(
  { descricao, vRbsn, vBc }: BaseDaMemoria,
  percentual: Decimal | undefined,
  { devido, pendente }: ValorRepartido,
): string {
  return (
    `Receita bruta do Simples Nacional de R$ ${moedaBr(vRbsn)} (${descricao}). ` +
    `A base de cálculo utilizada é de R$ ${moedaBr(vBc)}, com alíquota efetiva de ${percentualBr(percentual)}%. ` +
    `Valor devido de R$ ${moedaBr(devido)} e pendente/suspenso de R$ ${moedaBr(pendente)}.`
  );
}

const identificacaoDaReceita = (receita: LinhaReceita, vRbsn: Decimal) => ({
  vRBSNitem: moeda(vRbsn),
  tpRBSN: receita.cd,
  tpRBSNDescricao: receita.descricao,
});

export function semCalculo(insumo: Insumo): ResultadoDoItem {
  const vRbsn = receitaBruta(insumo);
  return { tribCalc: identificacaoDaReceita(insumo.receita, vRbsn), parcelas: { vRbsn } };
}

export function calcularTributos(insumo: Insumo): ResultadoDoItem {
  const { regime, receita, seletivo } = insumo;
  const vRbsn = receitaBruta(insumo);
  const { pIbs, pCbs } = aliquotasDaOperacao(insumo);
  const fator = Decimal.de(receita.fatorReceita);
  const pendente = receita.inPendenteSuspenso === true;
  const proporcional = vRbsn.vezes(fator);
  const vBc = proporcional.comEscala(2);
  const tributo = (percentual: Decimal | undefined): Decimal => {
    const incide = percentual && fator.sinal() !== 0;
    return (incide ? proporcional.vezes(percentual.pontoEsquerda(2)) : Decimal.ZERO).comEscala(2);
  };
  const geraIbs = regime.inGeraIbs === true;
  const ibs = geraIbs ? repartir(regime, tributo(pIbs), pendente) : undefined;
  const cbs = repartir(regime, tributo(pCbs), pendente);
  const total = [ibs?.devido, seletivo].reduce<Decimal>((soma, v) => (v ? soma.mais(v) : soma), cbs.devido);
  const daMemoria: BaseDaMemoria = { descricao: receita.descricao, vRbsn, vBc };
  const tribCalc = semAusentes<TributacaoSimples>({
    ...identificacaoDaReceita(receita, vRbsn),
    vBC: moeda(vBc),
    pIBSSN: geraIbs && pIbs ? aliquota(pIbs) : undefined,
    vIBSSN: ibs && moeda(ibs.devido),
    vIBSPendSusp: ibs && moeda(ibs.pendente),
    pCBSSN: pCbs && aliquota(pCbs),
    vCBSSN: moeda(cbs.devido),
    vCBSPendSusp: moeda(cbs.pendente),
    IS: seletivo && { valor: moeda(seletivo) },
    totalItem: moeda(total),
    memoriaCalculo: semAusentes<NonNullable<TributacaoSimples["memoriaCalculo"]>>({
      cbs: memoria(daMemoria, pCbs, cbs),
      ibs: ibs && memoria(daMemoria, pIbs, ibs),
    }),
  });
  return { tribCalc, parcelas: { vRbsn, vBc, ibs, cbs, seletivo } };
}

function somar(valores: (Decimal | undefined)[]): Decimal | undefined {
  return valores.reduce<Decimal | undefined>((soma, v) => (v ? (soma?.mais(v) ?? v) : soma), undefined);
}

export function totalizar(itens: ParcelasDoItem[]): TotalSimples | undefined {
  if (!itens.length) return undefined;
  const ibs = somar(itens.map((item) => item.ibs?.devido));
  const cbs = somar(itens.map((item) => item.cbs?.devido));
  const seletivo = somar(itens.map((item) => item.seletivo));
  const emMoeda = (valor: Decimal | undefined): string | undefined => valor && moeda(valor);
  return semAusentes<TotalSimples>({
    vRBSNtot: emMoeda(somar(itens.map((item) => item.vRbsn))),
    vBC: emMoeda(somar(itens.map((item) => item.vBc))),
    vIBSSNtot: emMoeda(ibs),
    vIBSSNtotPendSusp: emMoeda(somar(itens.map((item) => item.ibs?.pendente))),
    vCBSSNtot: emMoeda(cbs),
    vCBSSNtotPendSusp: emMoeda(somar(itens.map((item) => item.cbs?.pendente))),
    totalIs: emMoeda(seletivo),
    totalTributos: emMoeda(somar([ibs, cbs, seletivo])),
  });
}
