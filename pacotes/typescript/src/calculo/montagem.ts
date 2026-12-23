import { Decimal } from "../nucleo/decimal.js";
import { aliquotaPublicada, paraFracao, valorFiscal } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import { transferenciaCbs } from "./consultas-base.js";
import type { Contexto, Etapa, Tributo } from "./tributo.js";
import type { Item } from "./formas.js";

const { ZERO } = Decimal;
type Valores = [Decimal, Decimal, Decimal];
type Trio = [Tributo | undefined, Tributo | undefined, Tributo | undefined];

export interface Parte {
  gDif: Tributo["diferimento"];
  devido: Decimal;
  json: Record<string, unknown>;
}
export interface Grupo {
  vBC: Decimal;
  gIBSUF: Parte | undefined;
  gIBSMun: Parte | undefined;
  vIBS: Decimal;
  gCBS: Parte | undefined;
  gTribRegular: unknown;
  gTribCompraGov: unknown;
}
export interface Mono {
  gMonoPadrao: Record<string, Decimal> | undefined;
  gMonoReten: Record<string, Decimal> | undefined;
  gMonoRet: Record<string, Decimal> | undefined;
  gMonoDif: Record<string, Decimal> | undefined;
  vTotIBSMonoItem: Decimal;
  vTotCBSMonoItem: Decimal;
}
export interface IbsCbs {
  CST: string;
  cClassTrib: string;
  gIBSCBS: Grupo | undefined;
  gIBSCBSMono: Mono | undefined;
  memoriaCalculo: unknown;
}

function efetivos(b: Base, ctx: Contexto, [cbs, uf, mun]: Valores): Valores | undefined {
  const transferencia = transferenciaCbs(b, ctx.data);
  if (ctx.data < "2027-01-01") return undefined;
  const soma = cbs.mais(uf).mais(mun);
  const ente = ctx.tpEnteGov!;
  if (ente === 1) return [soma, ZERO, ZERO];
  const final = aliquotaPublicada(cbs.menos(cbs.vezes(paraFracao(transferencia))));
  const recebedor = soma.menos(final);
  return ente === 2 || ente === 3 ? [final, recebedor, ZERO] : [final, ZERO, recebedor];
}

function impacto(t: Tributo, aliquota: Decimal, valor: Decimal, vBC: Decimal): void {
  t.reducao ??= { pRedAliq: ZERO };
  if (t.regular) {
    t.reducao.pRedAliq = ZERO;
    t.reducao.pAliqEfet = ZERO;
    t.devido = ZERO;
    t.regular.aliquota = aliquota;
    t.regular.devido = valor;
    return;
  }
  t.reducao.pAliqEfet = aliquota;
  if (!t.diferimento) {
    t.devido = valor;
    return;
  }
  const exato = vBC.vezes(paraFracao(aliquota));
  t.diferimento.vDif = valorFiscal(exato.vezes(paraFracao(t.diferimento.pDif)));
  const devido = valorFiscal(exato).menos(t.diferimento.vDif);
  t.devido = devido.sinal() < 0 ? ZERO : devido;
}

function compraGov(b: Base, ctx: Contexto, trio: Trio, vBC: Decimal): Record<string, Decimal> | undefined {
  const tem = trio.map((t) => t?.compraGov !== undefined);
  if (!tem.some(Boolean)) return undefined;
  if (!tem.every(Boolean)) throw new Error("Erro ao consolidar valores de compras governamentais. Algum dos tributos não calculou compra governamental.");
  const [cbs, uf, mun] = trio as [Tributo, Tributo, Tributo];
  let aliquotas: Valores = [cbs.compraGov!.aliquota, uf.compraGov!.aliquota, mun.compraGov!.aliquota];
  let valores: Valores = [cbs.compraGov!.valor, uf.compraGov!.valor, mun.compraGov!.valor];
  const saida = { pAliqIBSUF: aliquotas[1], vTribIBSUF: valores[1], pAliqIBSMun: aliquotas[2], vTribIBSMun: valores[2], pAliqCBS: aliquotas[0], vTribCBS: valores[0] };
  const novas = efetivos(b, ctx, aliquotas);
  if (novas) {
    aliquotas = novas;
    valores = novas.map((a) => valorFiscal(vBC.vezes(paraFracao(a)))) as Valores;
  }
  trio.forEach((t, i) => impacto(t!, aliquotas[i]!, valores[i]!, vBC));
  return saida;
}

function regular([cbs, uf, mun]: Trio): Record<string, unknown> | undefined {
  let saida: Record<string, unknown> | undefined;
  for (const [t, sigla] of [[cbs, "CBS"], [uf, "IBSUF"], [mun, "IBSMun"]] as const) {
    const r = t?.regular;
    if (!r) {
      saida = undefined;
      continue;
    }
    saida ??= { CSTReg: r.cst, cClassTribReg: r.cClassTrib, pAliqEfetRegIBSUF: ZERO, vTribRegIBSUF: ZERO, pAliqEfetRegIBSMun: ZERO, vTribRegIBSMun: ZERO, pAliqEfetRegCBS: ZERO, vTribRegCBS: ZERO };
    saida["pAliqEfetReg" + sigla] = r.aliquota;
    saida["vTribReg" + sigla] = r.devido;
  }
  return saida;
}

function parte(t: Tributo | undefined, sigla: string): Parte | undefined {
  if (!t) return undefined;
  const gRed = t.reducao ? { pRedAliq: t.reducao.pRedAliq, pAliqEfet: t.reducao.pAliqEfet } : undefined;
  const gDif = t.diferimento ? { pDif: t.diferimento.pDif, vDif: t.diferimento.vDif } : undefined;
  return { gDif, devido: t.devido, json: { ["p" + sigla]: t.aliquota, gDif, gRed, ["v" + sigla]: t.devido } };
}

type Chave = "padrao" | "retencao" | "retido";

function etapa(trio: Trio, chave: Chave, q: string, nomes: (lado: "IBS" | "CBS") => [string, string], padrao: boolean): Record<string, Decimal> | undefined {
  const f: Etapa | undefined = trio[0]?.monofasia[chave];
  const i: Etapa | undefined = trio[1]?.monofasia[chave];
  if (!f && !i) return undefined;
  const [ai, vi] = nomes("IBS");
  const [ac, vc] = nomes("CBS");
  const ibs: [string, Decimal][] = [[ai, i?.aliquota ?? ZERO], [vi, i?.valor ?? ZERO]];
  const cbs: [string, Decimal][] = [[ac, f?.aliquota ?? ZERO], [vc, f?.valor ?? ZERO]];
  const ordem = padrao ? [ibs[0]!, cbs[0]!, ibs[1]!, cbs[1]!] : [...ibs, ...cbs];
  return Object.fromEntries([[q, (i ?? f)!.quantidade], ...ordem]);
}

function monofasia(trio: Trio): Mono | undefined {
  const gMonoPadrao = etapa(trio, "padrao", "qBCMono", (l) => [`adRem${l}`, `v${l}Mono`], true);
  const gMonoReten = etapa(trio, "retencao", "qBCMonoReten", (l) => [`adRem${l}Reten`, `v${l}MonoReten`], false);
  const gMonoRet = etapa(trio, "retido", "qBCMonoRet", (l) => [`adRem${l}Ret`, `v${l}MonoRet`], false);
  const fd = trio[0]?.monofasia.diferido;
  const id = trio[1]?.monofasia.diferido;
  const gMonoDif = fd || id ? { pDifIBS: id?.percentual ?? ZERO, vIBSMonoDif: id?.valor ?? ZERO, pDifCBS: fd?.percentual ?? ZERO, vCBSMonoDif: fd?.valor ?? ZERO } : undefined;
  if (!gMonoPadrao && !gMonoReten && !gMonoRet && !gMonoDif) return undefined;
  const total = (l: "IBS" | "CBS"): Decimal =>
    (gMonoPadrao?.[`v${l}Mono`] ?? ZERO).mais(gMonoReten?.[`v${l}MonoReten`] ?? ZERO).menos((gMonoDif as Record<string, Decimal> | undefined)?.[`v${l}MonoDif`] ?? ZERO);
  return { gMonoPadrao, gMonoReten, gMonoRet, gMonoDif, vTotIBSMonoItem: total("IBS"), vTotCBSMonoItem: total("CBS") };
}

export function montarIbsCbs(b: Base, item: Item, cbs: Tributo | undefined, uf: Tributo | undefined, mun: Tributo | undefined, ctx: Contexto, memoriaCalculo: unknown): IbsCbs {
  const trio: Trio = [cbs, uf, mun];
  const mono = monofasia(trio);
  let grupo: Grupo | undefined;
  if (!mono && (cbs || uf || mun)) {
    const vBC = (cbs ?? uf ?? mun)!.base;
    const gov = compraGov(b, ctx, trio, vBC);
    const gIBSUF = parte(uf, "IBSUF");
    const gIBSMun = parte(mun, "IBSMun");
    const gCBS = parte(cbs, "CBS");
    const tributacaoRegular = regular(trio);
    if (tributacaoRegular && gov) for (const k of Object.keys(gov)) gov[k] = ZERO;
    grupo = { vBC, gIBSUF, gIBSMun, vIBS: (uf?.devido ?? ZERO).mais(mun?.devido ?? ZERO), gCBS, gTribRegular: tributacaoRegular, gTribCompraGov: gov };
  }
  return { CST: item.cst, cClassTrib: item.cClassTrib, gIBSCBS: grupo, gIBSCBSMono: mono, memoriaCalculo };
}

export function exibirIbsCbs(x: IbsCbs): Record<string, unknown> {
  const g = x.gIBSCBS;
  return { ...x, gIBSCBS: g && { ...g, gIBSUF: g.gIBSUF?.json, gIBSMun: g.gIBSMun?.json, gCBS: g.gCBS?.json } };
}
