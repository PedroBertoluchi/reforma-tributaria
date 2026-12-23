import { ANO_DA_CBS_PLENA, ANO_DO_FIM_DO_ICMS } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroCampo, referenciaNula } from "../nucleo/erros.js";
import type { EntradaCbsIbsMercadorias, EntradaIsMercadorias, SaidaBaseMercadorias } from "../tipos.js";
import { PARCELAS_CIBS, PARCELAS_IS, type CampoDeParcela, type Parcelas } from "./formas.js";
import { numeroExato } from "./saida.js";

export type Mercadoria = EntradaIsMercadorias<Decimal> | EntradaCbsIbsMercadorias<Decimal>;

interface CampoRotulado {
  rotulo: string;
  campo: CampoDeParcela;
}

const ANO_DE_TESTE = 2026;
const PIS_E_COFINS: CampoRotulado[] = [
  { rotulo: "PIS", campo: "pis" },
  { rotulo: "PIS Importação", campo: "pisImportacao" },
  { rotulo: "COFINS", campo: "cofins" },
  { rotulo: "COFINS Importação", campo: "cofinsImportacao" },
];
const ICMS_E_ISS: CampoRotulado[] = [
  { rotulo: "ICMS", campo: "icms" },
  { rotulo: "ISS", campo: "iss" },
];
const NEGATIVA =
  "Base de cálculo não pode ser negativa. " +
  "A soma dos valores que não integram a base é maior que a soma dos valores que integram a base.";

function parcela(entrada: Mercadoria, campo: CampoDeParcela): Decimal {
  if (!Object.hasOwn(entrada, campo)) return Decimal.ZERO;
  const parcelas: Partial<Record<CampoDeParcela, Decimal>> = entrada;
  const valor = parcelas[campo];
  if (valor === undefined) throw referenciaNula();
  return valor;
}

function recusarTributoExtinto(entrada: Mercadoria, campos: CampoRotulado[], extincao: number): void {
  const informados = campos.filter(({ campo }) => parcela(entrada, campo).sinal() !== 0);
  if (entrada.anoFatoGerador < extincao || !informados.length) return;
  const rotulos = informados
    .map(({ rotulo }) => rotulo)
    .sort()
    .join(", ");
  throw erroCampo(`Os seguintes campos não podem ser informados a partir de ${extincao}: ${rotulos}`);
}

function baseDaMercadoria(entrada: Mercadoria, { integra, naoIntegra }: Parcelas): SaidaBaseMercadorias {
  const somar = (campos: readonly CampoDeParcela[]): Decimal =>
    Decimal.somar(campos.map((campo) => parcela(entrada, campo)));
  const baseCalculo = somar(integra).menos(somar(naoIntegra));
  if (baseCalculo.sinal() < 0) throw erroCampo(NEGATIVA);
  return { baseCalculo: numeroExato(baseCalculo) };
}

export function calcularIsMercadorias(entrada: Mercadoria): SaidaBaseMercadorias {
  if (entrada.anoFatoGerador < ANO_DA_CBS_PLENA) {
    throw erroCampo(`Para IS, o ano do fato gerador deve ser ${ANO_DA_CBS_PLENA} ou superior`);
  }
  recusarTributoExtinto(entrada, ICMS_E_ISS, ANO_DO_FIM_DO_ICMS);
  return baseDaMercadoria(entrada, PARCELAS_IS);
}

export function calcularCibsMercadorias(entrada: Mercadoria): SaidaBaseMercadorias {
  if (entrada.anoFatoGerador < ANO_DE_TESTE) {
    throw erroCampo(`Para CBS/IBS, o ano do fato gerador deve ser ${ANO_DE_TESTE} ou superior`);
  }
  recusarTributoExtinto(entrada, PIS_E_COFINS, ANO_DA_CBS_PLENA);
  recusarTributoExtinto(entrada, ICMS_E_ISS, ANO_DO_FIM_DO_ICMS);
  return baseDaMercadoria(entrada, PARCELAS_CIBS);
}
