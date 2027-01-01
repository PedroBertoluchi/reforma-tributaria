import { INICIO_DA_REDISTRIBUICAO_DA_COMPRA } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import { aliquotaPublicada, paraFracao, valorFiscal } from "../nucleo/formato.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import { transferenciaCbs } from "./aliquotas-do-tributo.js";
import { naoNegativo } from "./formulas.js";
import type { PorTributo } from "./montagem.js";
import type { ContextoDoCalculo, TributoCalculado } from "./tributo.js";

const { ZERO } = Decimal;
const ENTE_QUE_FICA_COM_TUDO = 1;
const ENTES_QUE_RECEBEM_NO_IBS_ESTADUAL = new Set([2, 3]);

export const COMPRA_GOVERNAMENTAL_ZERADA = {
  pAliqIBSUF: ZERO,
  vTribIBSUF: ZERO,
  pAliqIBSMun: ZERO,
  vTribIBSMun: ZERO,
  pAliqCBS: ZERO,
  vTribCBS: ZERO,
};

type Parcela = NonNullable<TributoCalculado["compraGov"]>;

function redistribuir(
  tabelas: TabelasDoMotor,
  { data, tpEnteGov }: ContextoDoCalculo,
  { cbs, ibsUf, ibsMun }: PorTributo<Decimal>,
): PorTributo<Decimal> | undefined {
  const transferencia = transferenciaCbs(tabelas, data);
  if (data < INICIO_DA_REDISTRIBUICAO_DA_COMPRA) return undefined;
  const soma = cbs.mais(ibsUf).mais(ibsMun);
  const ente = tpEnteGov!;
  if (ente === ENTE_QUE_FICA_COM_TUDO) return { cbs: soma, ibsUf: ZERO, ibsMun: ZERO };
  const federal = aliquotaPublicada(cbs.menos(cbs.vezes(paraFracao(transferencia))));
  const recebida = soma.menos(federal);
  if (ENTES_QUE_RECEBEM_NO_IBS_ESTADUAL.has(ente)) return { cbs: federal, ibsUf: recebida, ibsMun: ZERO };
  return { cbs: federal, ibsUf: ZERO, ibsMun: recebida };
}

function aplicarCompraGovernamental(tributo: TributoCalculado, { aliquota, valor }: Parcela, base: Decimal): void {
  if (tributo.regular) {
    tributo.reducao = { pRedAliq: ZERO, pAliqEfet: ZERO };
    tributo.devido = ZERO;
    tributo.regular.aliquota = aliquota;
    tributo.regular.devido = valor;
    return;
  }
  tributo.reducao = { pRedAliq: tributo.reducao?.pRedAliq ?? ZERO, pAliqEfet: aliquota };
  if (!tributo.diferimento) {
    tributo.devido = valor;
    return;
  }
  const exato = base.vezes(paraFracao(aliquota));
  tributo.diferimento.vDif = valorFiscal(exato.vezes(paraFracao(tributo.diferimento.pDif)));
  tributo.devido = naoNegativo(valorFiscal(exato).menos(tributo.diferimento.vDif));
}

export function consolidarCompraGovernamental(
  tabelas: TabelasDoMotor,
  contexto: ContextoDoCalculo,
  { cbs, ibsUf, ibsMun }: PorTributo<TributoCalculado | undefined>,
  base: Decimal,
): typeof COMPRA_GOVERNAMENTAL_ZERADA | undefined {
  const calculadas = [cbs, ibsUf, ibsMun].map((tributo) => tributo?.compraGov !== undefined);
  if (!calculadas.some(Boolean)) return undefined;
  if (!calculadas.every(Boolean)) {
    throw new Error(
      "Erro ao consolidar valores de compras governamentais. " +
        "Algum dos tributos não calculou compra governamental.",
    );
  }
  const originais = { cbs: cbs!.compraGov!, ibsUf: ibsUf!.compraGov!, ibsMun: ibsMun!.compraGov! };
  const redistribuidas = redistribuir(tabelas, contexto, {
    cbs: originais.cbs.aliquota,
    ibsUf: originais.ibsUf.aliquota,
    ibsMun: originais.ibsMun.aliquota,
  });
  const parcela = (original: Parcela, aliquota: Decimal | undefined): Parcela =>
    aliquota ? { aliquota, valor: valorFiscal(base.vezes(paraFracao(aliquota))) } : original;
  aplicarCompraGovernamental(cbs!, parcela(originais.cbs, redistribuidas?.cbs), base);
  aplicarCompraGovernamental(ibsUf!, parcela(originais.ibsUf, redistribuidas?.ibsUf), base);
  aplicarCompraGovernamental(ibsMun!, parcela(originais.ibsMun, redistribuidas?.ibsMun), base);
  return {
    pAliqIBSUF: originais.ibsUf.aliquota,
    vTribIBSUF: originais.ibsUf.valor,
    pAliqIBSMun: originais.ibsMun.aliquota,
    vTribIBSMun: originais.ibsMun.valor,
    pAliqCBS: originais.cbs.aliquota,
    vTribCBS: originais.cbs.valor,
  };
}
