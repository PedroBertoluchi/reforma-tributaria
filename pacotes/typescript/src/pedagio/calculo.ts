import { aliquotaPadrao } from "../calculo/aliquota-padrao.js";
import { TRIBUTO, ufPorSigla } from "../calculo/consultas-base.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import { aliquotaPublicada, moeda, paraFracao, paraPercentual } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import type { OperacaoPedagio, TrechoPedagio } from "./formas.js";
import { ratear } from "./rateio.js";
import { numeroExato } from "../base/saida.js";

export interface TributoTrecho {
  aliquota: number;
  aliquotaEfetiva: number;
  tributoCalculado: number;
}

export interface TotalTributoPedagio {
  baseCalculo: string;
  valorApurado: string;
  valorDevido: string;
  valorTributo: string;
}

export interface SaidaPedagio {
  baseCalculo: number;
  cClassTrib: string;
  cst: string;
  dataHoraEmissao: string;
  extensaoTotal: number;
  municipioOrigem: number;
  total: { cbsTotal: TotalTributoPedagio; ibsEstadualTotal: TotalTributoPedagio; ibsMunicipalTotal: TotalTributoPedagio };
  trechos: {
    baseCalculo: number;
    cbs: TributoTrecho;
    extensaoTrecho: number;
    ibsEstadual: TributoTrecho;
    ibsMunicipal: TributoTrecho;
    municipio: number;
    numero: number;
    uf: string;
  }[];
  ufMunicipioOrigem: string;
}

const numero = (v: Decimal): number => numeroExato(v) as number;

function validarMunicipio(b: Base, municipio: number, uf: string): void {
  const m = b.um("municipios", "codigo", municipio);
  if (!m) throw b.erro("MunicipioNaoEncontrado", municipio);
  if (m["uf"] !== ufPorSigla(b, uf)) throw b.erro("MunicipioNaoPertencente", municipio, uf);
}

function ratearTributo(trechos: TrechoPedagio[], aliquotas: Decimal[], base: Decimal, extensaoTotal: Decimal) {
  const parcelas = ratear(trechos.map((t, i) => base.vezes(aliquotas[i]!).vezes(t.extensao).dividir(extensaoTotal)));
  const linhas = trechos.map((t, i): TributoTrecho => ({
    aliquota: numero(paraPercentual(aliquotas[i]!)),
    aliquotaEfetiva: numero(aliquotaPublicada(paraPercentual(aliquotas[i]!.vezes(t.extensao).dividir(extensaoTotal)))),
    tributoCalculado: numero(parcelas[i]!),
  }));
  return { linhas, soma: parcelas.reduce((s, v) => s.mais(v), Decimal.ZERO) };
}

export function calcularPedagio(b: Base, op: OperacaoPedagio): SaidaPedagio {
  const informados: NonNullable<(typeof op.trechos)[number]>[] = [];
  const vistos = new Set<number>();
  for (const t of op.trechos) {
    if (!t) throw new TypeError();
    if (vistos.has(t.numero)) throw erroCampo(`Número de trecho duplicado: ${t.numero}`);
    vistos.add(t.numero);
    informados.push(t);
  }

  validarMunicipio(b, op.codigoMunicipioOrigem, op.ufMunicipioOrigem);
  for (const t of informados) validarMunicipio(b, t.municipio, t.uf);

  const trechos = [...informados].sort((x, y) => x.numero - y.numero);
  const extensaoTotal = informados.reduce((s, t) => s.mais(t.extensao), Decimal.ZERO);
  const data = op.dataHoraEmissao.slice(0, 10);
  const aliquota = (tributo: number, codigoUf: number | null, municipio: number | null): Decimal => paraFracao(aliquotaPadrao(b, tributo, codigoUf, municipio, data));
  const aliquotas = trechos.map((t) => ({
    cbs: aliquota(TRIBUTO.CBS, null, null),
    ibsEstadual: aliquota(TRIBUTO.IBSUF, ufPorSigla(b, t.uf)!, null),
    ibsMunicipal: aliquota(TRIBUTO.IBSMUN, null, t.municipio),
  }));
  const ratearPor = (qual: "cbs" | "ibsEstadual" | "ibsMunicipal") =>
    ratearTributo(trechos, aliquotas.map((a) => a[qual]), op.baseCalculo, extensaoTotal);
  const cbs = ratearPor("cbs");
  const ibsEstadual = ratearPor("ibsEstadual");
  const ibsMunicipal = ratearPor("ibsMunicipal");
  const total = (soma: Decimal): TotalTributoPedagio => ({
    baseCalculo: moeda(op.baseCalculo),
    valorApurado: moeda(soma),
    valorDevido: moeda(soma),
    valorTributo: moeda(soma),
  });

  return {
    baseCalculo: numero(op.baseCalculo),
    cClassTrib: op.cClassTrib,
    cst: op.cst,
    dataHoraEmissao: op.dataHoraEmissao.replace(/[+-]00:00$/, "Z"),
    extensaoTotal: numero(extensaoTotal),
    municipioOrigem: op.codigoMunicipioOrigem,
    total: { cbsTotal: total(cbs.soma), ibsEstadualTotal: total(ibsEstadual.soma), ibsMunicipalTotal: total(ibsMunicipal.soma) },
    trechos: trechos.map((t, i) => ({
      baseCalculo: numero(op.baseCalculo),
      cbs: cbs.linhas[i]!,
      extensaoTrecho: numero(t.extensao),
      ibsEstadual: ibsEstadual.linhas[i]!,
      ibsMunicipal: ibsMunicipal.linhas[i]!,
      municipio: t.municipio,
      numero: t.numero,
      uf: t.uf,
    })),
    ufMunicipioOrigem: op.ufMunicipioOrigem,
  };
}
