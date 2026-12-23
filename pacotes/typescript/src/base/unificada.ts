import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import { COMPONENTES, type Componentes } from "./formas.js";

export type Natureza = "BEM" | "SERVICO";
type Regra = [soma: boolean, bases: string, natureza: Natureza | undefined, desde: number, ate: number, documentos: number[]];

const AMBOS = [55, 65];
const REGRAS: Record<(typeof COMPONENTES)[number], Regra> = {
  vProd: [true, "RG IS SN", undefined, 2026, 2033, AMBOS],
  vFrete: [true, "RG IS SN", undefined, 2026, 2033, AMBOS],
  vSeg: [true, "RG IS SN", undefined, 2026, 2033, AMBOS],
  vOutro: [true, "RG IS SN", undefined, 2026, 2033, AMBOS],
  vII: [true, "RG IS", "BEM", 2026, 2033, [55]],
  vIS: [true, "RG SN", undefined, 2027, 2033, AMBOS],
  vDesc: [false, "RG IS SN", undefined, 2026, 2033, AMBOS],
  vPIS: [false, "RG IS", undefined, 2026, 2026, AMBOS],
  vCOFINS: [false, "RG IS", undefined, 2026, 2026, AMBOS],
  vICMS: [false, "RG IS", "BEM", 2026, 2032, AMBOS],
  vICMSUFDest: [false, "RG IS", "BEM", 2026, 2032, [55]],
  vFCP: [false, "RG IS", "BEM", 2026, 2032, AMBOS],
  vFCPUFDest: [false, "RG IS", "BEM", 2026, 2032, [55]],
  vICMSMono: [false, "RG IS", "BEM", 2026, 2032, AMBOS],
  vISSQN: [false, "RG IS", "SERVICO", 2026, 2032, AMBOS],
};

export function calcularUnificada(componentes: Componentes, ano: number, natureza: Natureza | undefined, tpDoc: number | undefined) {
  if (tpDoc !== 55 && tpDoc !== 65) throw erroCampo("Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)");
  const totais = { RG: Decimal.ZERO, IS: Decimal.ZERO, SN: Decimal.ZERO };
  const avisos: string[] = [];
  for (const nome of COMPONENTES) {
    const [soma, bases, apenas, desde, ate, documentos] = REGRAS[nome];
    const valor = componentes[nome];
    if (!valor || valor.sinal() === 0) continue;
    if (ano < desde || ano > ate) avisos.push(`Campo ${nome} não compõe as bases para o ano ${ano} (vigência ${desde}–${ate}) e foi ignorado no cálculo`);
    else if (apenas && apenas !== natureza) avisos.push(`Campo ${nome} não compõe as bases para a natureza ${natureza ?? "null"} (aplicável apenas a ${apenas}) e foi ignorado no cálculo`);
    else if (!documentos.includes(tpDoc)) avisos.push(`Campo ${nome} não compõe as bases para o documento modelo ${tpDoc} e foi ignorado no cálculo`);
    else for (const base of ["RG", "IS", "SN"] as const) if (bases.includes(base)) totais[base] = soma ? totais[base].mais(valor) : totais[base].menos(valor);
  }
  return { baseRG: totais.RG, baseIS: totais.IS, baseSN: totais.SN, avisos };
}
