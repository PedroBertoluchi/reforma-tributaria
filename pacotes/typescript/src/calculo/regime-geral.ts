import { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { moedaBr, percentualBr, publicar } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import * as c from "./consultas-base.js";
import { classificar, tipoDfe, type Classificado, type Dfe } from "./classificar.js";
import { memoria } from "./memoria.js";
import { exibirIbsCbs, montarIbsCbs, type IbsCbs } from "./montagem.js";
import { calcularSeletivo, type Seletivo } from "./seletivo.js";
import { totalizar } from "./totais.js";
import { calcularCbsIbs, type Contexto, type Tributo } from "./tributo.js";
import type { Item, Operacao } from "./formas.js";

export interface Objeto {
  nObj: number;
  tribCalc: { IS: Seletivo | undefined; IBSCBS: IbsCbs };
  calculoSimulado: boolean;
}

function memoriaCbsIbs(b: Base, cls: Classificado, t: Tributo | undefined, item: Item, data: string): string {
  return memoria(b, cls.classificacaoMemoria, cls.tratamentoMemoria, data, (norma) => ({
    norma,
    base_calculo: moedaBr(t ? t.base : item.baseCalculo),
    aliquota_ad_valorem: percentualBr(t?.aliquota),
    aliquota_ad_rem: percentualBr(t?.monofasia.padrao?.aliquota),
    quantidade: item.quantidade!.toString(),
    unidade: item.unidade!,
    percentual_reducao: percentualBr(t?.reducao?.pRedAliq),
    percentual_diferimento: percentualBr(t?.diferimento?.pDif),
    valor_diferimento: moedaBr(t?.diferimento?.vDif),
    aliquota_desoneracao: percentualBr(null),
    montante_desoneracao: moedaBr(null),
  }));
}

export function processarItem(b: Base, op: Operacao, item: Item, data: string, dfe: Dfe | undefined, codigoUf: number): Objeto["tribCalc"] {
  const cls = classificar(b, op, item, data, dfe);
  const ctx: Contexto = {
    data,
    codigoUf,
    municipio: op.municipio,
    tpEnteGov: op.gCompraGov?.tpEnteGov,
    redutorCompraGov: op.gCompraGov ? c.redutorCompraGov(b, data) : Decimal.ZERO,
  };
  const seletivo = cls.is ? calcularSeletivo(b, item, cls.is, data) : undefined;
  const calculado = seletivo?.vIS ?? Decimal.ZERO;
  const [cbs, uf, mun] = [c.TRIBUTO.CBS, c.TRIBUTO.IBSUF, c.TRIBUTO.IBSMUN].map((t) => calcularCbsIbs(b, t, ctx, item, cls, calculado));
  const memoriaCalculo = {
    cbs: memoriaCbsIbs(b, cls, cbs, item, data),
    ibsUF: memoriaCbsIbs(b, cls, uf, item, data),
    ibsMun: memoriaCbsIbs(b, cls, mun, item, data),
  };
  return { IS: seletivo, IBSCBS: montarIbsCbs(b, item, cbs, uf, mun, ctx, memoriaCalculo) };
}

export function dataAplicavel(b: Base, dhFatoGerador: string | undefined, dataHoraEmissao: string | undefined): string {
  const dh = dhFatoGerador ?? dataHoraEmissao;
  if (dh === undefined) throw b.erroCom("DataFatoGeradorNaoInformada", "padrao");
  return dh.slice(0, 10);
}

export function prepararOperacao(b: Base, op: Operacao): { data: string; dfe: Dfe | undefined; codigoUf: number } {
  op.uf = c.validarLocal(b, op.uf, op.municipio);
  const data = dataAplicavel(b, op.dhFatoGerador, op.dataHoraEmissao);
  const dfe = tipoDfe(b, op.tpDoc, data);
  return { data, dfe, codigoUf: c.ufPorSigla(b, op.uf)! };
}

export function cabecalho(b: Base, op: Operacao, data: string): { gCompraGov: unknown } | undefined {
  const g = op.gCompraGov;
  return g ? { gCompraGov: { tpEnteGov: g.tpEnteGov, pRedutor: c.redutorCompraGov(b, data), tpOperGov: g.tpOperGov } } : undefined;
}

export function montarRoc(objetos: Objeto[], oper: unknown): unknown {
  objetos.sort((x, y) => x.nObj - y.nObj);
  return publicar({
    oper,
    objetos: objetos.map((o) => ({ nObj: o.nObj, tribCalc: { IS: o.tribCalc.IS, IBSCBS: exibirIbsCbs(o.tribCalc.IBSCBS) }, calculoSimulado: o.calculoSimulado })),
    total: { tribCalc: totalizar(objetos) },
  });
}

export function calcularObjeto(b: Base, op: Operacao, item: Item, ctx: ReturnType<typeof prepararOperacao>): Objeto {
  return { nObj: item.numero, tribCalc: processarItem(b, op, item, ctx.data, ctx.dfe, ctx.codigoUf), calculoSimulado: item.aliquotasNominais !== undefined };
}

export function calcularOperacao(b: Base, op: Operacao): unknown {
  const ctx = prepararOperacao(b, op);
  const objetos = op.itens.map((item) => {
    if (!item) throw new TypeError();
    return calcularObjeto(b, op, item, ctx);
  });
  return montarRoc(objetos, cabecalho(b, op, ctx.data));
}
