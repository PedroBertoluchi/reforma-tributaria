import type { Decimal } from "../nucleo/decimal.js";
import {
  aliquotaPublicada,
  moedaBr,
  paraFracao,
  paraPercentual,
  percentualBr,
  valorFiscal,
} from "../nucleo/formato.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { TributacaoDoItem } from "../tipos.js";
import type { ItemCompleto } from "./classificar.js";
import { AUSENTES, avaliarFormula, temExpressao } from "./formulas.js";
import { memoria } from "./memoria.js";
import type { EnquadramentoDoSeletivo } from "./seletivo-do-item.js";

type Seletivo = NonNullable<TributacaoDoItem<Decimal>["IS"]>;

export function calcularSeletivo(
  tabelas: TabelasDoMotor,
  item: ItemCompleto,
  enquadramento: EnquadramentoDoSeletivo,
  data: string,
): Seletivo {
  const declarado = item.impostoSeletivo!;
  const { tratamento, aliquotas } = enquadramento;
  const { quantidade, unidade } = declarado;
  const adValorem = aliquotas.adValorem ? paraFracao(aliquotaPublicada(aliquotas.adValorem)) : undefined;
  const adRem = aliquotas.adRem ? aliquotaPublicada(aliquotas.adRem) : undefined;
  const variaveis = {
    ...AUSENTES,
    quantidade,
    aliquota: undefined,
    aliquotaEfetiva: undefined,
    baseCalculoInformada: declarado.baseCalculo,
    impostoSeletivoInformado: declarado.impostoInformado,
    impostoSeletivoCalculado: undefined,
    percentualReducao: undefined,
    aliquotaAdValorem: adValorem,
    aliquotaAdRem: adRem,
  };
  const base = valorFiscal(avaliarFormula(tratamento.baseCalculo, variaveis));
  const daBase = { ...variaveis, baseCalculo: base };
  const calculado = valorFiscal(avaliarFormula(tratamento.tributoCalculado, daBase));
  const devido = temExpressao(tratamento.tributoDevido)
    ? valorFiscal(avaliarFormula(tratamento.tributoDevido, { ...daBase, tributoCalculado: calculado }))
    : undefined;
  const pIS = adValorem ? paraPercentual(adValorem) : undefined;
  return {
    CSTIS: declarado.cst,
    cClassTribIS: declarado.cClassTrib,
    vBCIS: base,
    pIS,
    pISEspec: adRem,
    adRemIS: adRem,
    uTrib: unidade,
    qTrib: quantidade,
    vIS: devido,
    memoriaCalculo: memoria(tabelas, enquadramento, data, (norma) => ({
      norma,
      base_calculo: moedaBr(base),
      aliquota_ad_valorem: percentualBr(pIS),
      aliquota_ad_rem: percentualBr(adRem),
      quantidade: quantidade?.toString() ?? "",
      unidade: unidade ?? "",
    })),
  };
}
