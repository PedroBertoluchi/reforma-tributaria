import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import type { EntradaBaseUnificada } from "../tipos.js";
import { COMPONENTES, type Componentes } from "./formas.js";

export type Natureza = EntradaBaseUnificada["natureza"];

type BaseComposta = "RG" | "IS" | "SN";

interface RegraDoComponente {
  soma: boolean;
  bases: BaseComposta[];
  natureza?: Natureza;
  desde: number;
  ate: number;
  documentos: number[];
}

interface Contexto {
  ano: number;
  natureza: Natureza | undefined;
  tpDoc: number;
}

const NFE = 55;
const NFCE = 65;
const AMBOS = [NFE, NFCE];
const TODAS: BaseComposta[] = ["RG", "IS", "SN"];
const RG_IS: BaseComposta[] = ["RG", "IS"];
const REGRAS: Record<(typeof COMPONENTES)[number], RegraDoComponente> = {
  vProd: {
    soma: true,
    bases: TODAS,
    desde: 2026,
    ate: 2033,
    documentos: AMBOS,
  },
  vFrete: {
    soma: true,
    bases: TODAS,
    desde: 2026,
    ate: 2033,
    documentos: AMBOS,
  },
  vSeg: { soma: true, bases: TODAS, desde: 2026, ate: 2033, documentos: AMBOS },
  vOutro: {
    soma: true,
    bases: TODAS,
    desde: 2026,
    ate: 2033,
    documentos: AMBOS,
  },
  vII: {
    soma: true,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2033,
    documentos: [NFE],
  },
  vIS: {
    soma: true,
    bases: ["RG", "SN"],
    desde: 2027,
    ate: 2033,
    documentos: AMBOS,
  },
  vDesc: {
    soma: false,
    bases: TODAS,
    desde: 2026,
    ate: 2033,
    documentos: AMBOS,
  },
  vPIS: {
    soma: false,
    bases: RG_IS,
    desde: 2026,
    ate: 2026,
    documentos: AMBOS,
  },
  vCOFINS: {
    soma: false,
    bases: RG_IS,
    desde: 2026,
    ate: 2026,
    documentos: AMBOS,
  },
  vICMS: {
    soma: false,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2032,
    documentos: AMBOS,
  },
  vICMSUFDest: {
    soma: false,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2032,
    documentos: [NFE],
  },
  vFCP: {
    soma: false,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2032,
    documentos: AMBOS,
  },
  vFCPUFDest: {
    soma: false,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2032,
    documentos: [NFE],
  },
  vICMSMono: {
    soma: false,
    bases: RG_IS,
    natureza: "BEM",
    desde: 2026,
    ate: 2032,
    documentos: AMBOS,
  },
  vISSQN: {
    soma: false,
    bases: RG_IS,
    natureza: "SERVICO",
    desde: 2026,
    ate: 2032,
    documentos: AMBOS,
  },
};

function avisoDeComponenteIgnorado(nome: keyof Componentes, contexto: Contexto): string | undefined {
  const { ano, natureza, tpDoc } = contexto;
  const regra = REGRAS[nome];
  const ignorado = (motivo: string): string => `Campo ${nome} não compõe as bases ${motivo} e foi ignorado no cálculo`;
  if (ano < regra.desde || ano > regra.ate) {
    return ignorado(`para o ano ${ano} (vigência ${regra.desde}–${regra.ate})`);
  }
  if (regra.natureza && regra.natureza !== natureza) {
    return ignorado(`para a natureza ${natureza ?? "null"} (aplicável apenas a ${regra.natureza})`);
  }
  return regra.documentos.includes(tpDoc) ? undefined : ignorado(`para o documento modelo ${tpDoc}`);
}

export function calcularUnificada(
  componentes: Componentes,
  ano: number,
  natureza: Natureza | undefined,
  tpDoc: number | undefined,
) {
  if (tpDoc !== NFE && tpDoc !== NFCE) throw erroCampo("Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)");
  const totais = { RG: Decimal.ZERO, IS: Decimal.ZERO, SN: Decimal.ZERO };
  const avisos: string[] = [];
  for (const nome of COMPONENTES) {
    const valor = componentes[nome];
    if (!valor || valor.sinal() === 0) continue;
    const aviso = avisoDeComponenteIgnorado(nome, { ano, natureza, tpDoc });
    if (aviso) {
      avisos.push(aviso);
      continue;
    }
    const { soma, bases } = REGRAS[nome];
    for (const base of bases) totais[base] = soma ? totais[base].mais(valor) : totais[base].menos(valor);
  }
  return { baseRG: totais.RG, baseIS: totais.IS, baseSN: totais.SN, avisos };
}
