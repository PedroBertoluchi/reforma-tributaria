import { avaliar } from "../nucleo/avaliador.js";
import { Decimal } from "../nucleo/decimal.js";
import { aliquotaPublicada, moedaBr, paraFracao, paraPercentual, percentualBr, valorFiscal } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import type { Classificado } from "./classificar.js";
import type { Item } from "./formas.js";
import { memoria } from "./memoria.js";

export interface Seletivo {
  CSTIS: string;
  cClassTribIS: string;
  vBCIS: Decimal;
  pIS: Decimal | undefined;
  pISEspec: Decimal | undefined;
  adRemIS: Decimal | undefined;
  uTrib: string | undefined;
  qTrib: Decimal | undefined;
  vIS: Decimal | undefined;
  memoriaCalculo: string;
}

export function calcularSeletivo(b: Base, item: Item, cls: NonNullable<Classificado["is"]>, data: string): Seletivo {
  const is = item.impostoSeletivo!;
  const t = cls.tratamento;
  const adValorem = cls.aliquota.adValorem ? paraFracao(aliquotaPublicada(cls.aliquota.adValorem)) : undefined;
  const adRem = cls.aliquota.adRem ? aliquotaPublicada(cls.aliquota.adRem) : undefined;
  const { ZERO } = Decimal;
  const variaveis = new Map<string, Decimal>(
    Object.entries({
      quantidade: is.quantidade ?? ZERO,
      aliquota: ZERO,
      aliquotaEfetiva: ZERO,
      baseCalculoInformada: is.baseCalculo ?? ZERO,
      impostoSeletivoInformado: is.impostoInformado ?? ZERO,
      impostoSeletivoCalculado: ZERO,
      percentualReducao: ZERO,
      aliquotaPadraoOuReferencia: ZERO,
      aliquotaReferencia: ZERO,
      aliquotaAdValorem: adValorem ?? ZERO,
      aliquotaAdRem: adRem ?? ZERO,
      ajuste: ZERO,
      redutor: ZERO,
    }),
  );
  const base = valorFiscal(avaliar(t["baseCalculo"], variaveis));
  variaveis.set("baseCalculo", base);
  const calculado = valorFiscal(avaliar(t["tributoCalculado"], variaveis));
  variaveis.set("tributoCalculado", calculado);
  const devido = String(t["tributoDevido"] ?? "").trim() ? valorFiscal(avaliar(t["tributoDevido"], variaveis)) : undefined;
  const pIS = adValorem ? paraPercentual(adValorem) : undefined;
  return {
    CSTIS: is.cst,
    cClassTribIS: is.cClassTrib,
    vBCIS: base,
    pIS,
    pISEspec: adRem,
    adRemIS: adRem,
    uTrib: is.unidade,
    qTrib: is.quantidade,
    vIS: devido,
    memoriaCalculo: memoria(b, cls.classificacao, t, data, (norma) => ({
      norma,
      base_calculo: moedaBr(base),
      aliquota_ad_valorem: percentualBr(pIS),
      aliquota_ad_rem: percentualBr(adRem),
      quantidade: is.quantidade?.toString() ?? "",
      unidade: is.unidade ?? "",
    })),
  };
}
