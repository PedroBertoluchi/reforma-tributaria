import { numeroExato } from "../base/saida.js";
import { aliquotaPadrao } from "../calculo/aliquotas-do-tributo.js";
import { ufPorSigla } from "../calculo/local.js";
import { TRIBUTO } from "../calculo/situacoes.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroCampo, referenciaNula } from "../nucleo/erros.js";
import { aliquotaPublicada, moeda, paraFracao, paraPercentual } from "../nucleo/formato.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { SaidaPedagio, TotalTributoPedagio, TributoTrecho } from "../tipos.js";
import type { OperacaoPedagio, TrechoPedagio } from "./formas.js";
import { ratear } from "./rateio.js";

interface Percurso {
  trechos: TrechoPedagio[];
  extensaoTotal: Decimal;
  baseCalculo: Decimal;
}

function trechosSemRepeticao({ trechos }: OperacaoPedagio): TrechoPedagio[] {
  const numeros = new Set<number>();
  return trechos.map((trecho) => {
    if (!trecho) throw referenciaNula();
    if (numeros.has(trecho.numero)) throw erroCampo(`Número de trecho duplicado: ${trecho.numero}`);
    numeros.add(trecho.numero);
    return trecho;
  });
}

function validarMunicipio(tabelas: TabelasDoMotor, codigo: number, uf: string): void {
  const municipio = tabelas.um("municipios", "codigo", codigo);
  if (!municipio) throw tabelas.erro("MunicipioNaoEncontrado", codigo);
  if (municipio.uf !== ufPorSigla(tabelas, uf)) throw tabelas.erro("MunicipioNaoPertencente", codigo, uf);
}

function aliquotasDoTrecho(tabelas: TabelasDoMotor, { uf, municipio }: TrechoPedagio, data: string) {
  const fracao = (tributo: number, codigoUf: number | null, doMunicipio: number | null): Decimal =>
    paraFracao(aliquotaPadrao(tabelas, tributo, { codigoUf, municipio: doMunicipio }, data));
  return {
    cbs: fracao(TRIBUTO.CBS, null, null),
    ibsEstadual: fracao(TRIBUTO.IBSUF, ufPorSigla(tabelas, uf)!, null),
    ibsMunicipal: fracao(TRIBUTO.IBSMUN, null, municipio),
  };
}

function ratearTributo({ trechos, extensaoTotal, baseCalculo }: Percurso, aliquotas: Decimal[]) {
  const proporcional = (valor: Decimal, { extensao }: TrechoPedagio): Decimal =>
    valor.vezes(extensao).dividir(extensaoTotal);
  const parcelas = ratear(trechos.map((trecho, i) => proporcional(baseCalculo.vezes(aliquotas[i]!), trecho)));
  const porTrecho = trechos.map((trecho, i): TributoTrecho => ({
    aliquota: numeroExato(paraPercentual(aliquotas[i]!)),
    aliquotaEfetiva: numeroExato(aliquotaPublicada(proporcional(paraPercentual(aliquotas[i]!), trecho))),
    tributoCalculado: numeroExato(parcelas[i]!),
  }));
  return { porTrecho, soma: Decimal.somar(parcelas) };
}

function totalDoTributo(baseCalculo: Decimal, soma: Decimal): TotalTributoPedagio {
  const valor = moeda(soma);
  return { baseCalculo: moeda(baseCalculo), valorApurado: valor, valorDevido: valor, valorTributo: valor };
}

export function calcularPedagio(tabelas: TabelasDoMotor, operacao: OperacaoPedagio): SaidaPedagio {
  const { baseCalculo, codigoMunicipioOrigem, ufMunicipioOrigem, dataHoraEmissao } = operacao;
  const informados = trechosSemRepeticao(operacao);
  validarMunicipio(tabelas, codigoMunicipioOrigem, ufMunicipioOrigem);
  for (const { municipio, uf } of informados) validarMunicipio(tabelas, municipio, uf);

  const trechos = [...informados].sort((primeiro, segundo) => primeiro.numero - segundo.numero);
  const extensaoTotal = Decimal.somar(trechos.map(({ extensao }) => extensao));
  const data = dataHoraEmissao.slice(0, 10);
  const aliquotas = trechos.map((trecho) => aliquotasDoTrecho(tabelas, trecho, data));
  const percurso = { trechos, extensaoTotal, baseCalculo };
  const doTributo = (tributo: keyof (typeof aliquotas)[number]) => aliquotas.map((doTrecho) => doTrecho[tributo]);
  const cbs = ratearTributo(percurso, doTributo("cbs"));
  const ibsEstadual = ratearTributo(percurso, doTributo("ibsEstadual"));
  const ibsMunicipal = ratearTributo(percurso, doTributo("ibsMunicipal"));

  return {
    baseCalculo: numeroExato(baseCalculo),
    cClassTrib: operacao.cClassTrib,
    cst: operacao.cst,
    dataHoraEmissao: dataHoraEmissao.replace(/[+-]00:00$/, "Z"),
    extensaoTotal: numeroExato(extensaoTotal),
    municipioOrigem: codigoMunicipioOrigem,
    total: {
      cbsTotal: totalDoTributo(baseCalculo, cbs.soma),
      ibsEstadualTotal: totalDoTributo(baseCalculo, ibsEstadual.soma),
      ibsMunicipalTotal: totalDoTributo(baseCalculo, ibsMunicipal.soma),
    },
    trechos: trechos.map((trecho, i) => ({
      baseCalculo: numeroExato(baseCalculo),
      cbs: cbs.porTrecho[i]!,
      extensaoTrecho: numeroExato(trecho.extensao),
      ibsEstadual: ibsEstadual.porTrecho[i]!,
      ibsMunicipal: ibsMunicipal.porTrecho[i]!,
      municipio: trecho.municipio,
      numero: trecho.numero,
      uf: trecho.uf,
    })),
    ufMunicipioOrigem,
  };
}
