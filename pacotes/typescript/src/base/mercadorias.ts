import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import { PARCELAS_CIBS, PARCELAS_IS } from "./formas.js";
import { numeroExato } from "./saida.js";

export type Mercadoria = { anoFatoGerador: number } & Record<string, unknown>;

const NEGATIVA = "Base de cálculo não pode ser negativa. A soma dos valores que não integram a base é maior que a soma dos valores que integram a base.";

function ler(e: Mercadoria, campo: string): Decimal {
  if (!Object.hasOwn(e, campo)) return Decimal.ZERO;
  const v = e[campo];
  if (v === undefined) throw new TypeError();
  return v as Decimal;
}

function vigencia(e: Mercadoria, campos: [string, string][], extincao: number): void {
  const informados = campos.filter(([, campo]) => ler(e, campo).sinal() !== 0).map(([nome]) => nome);
  if (e.anoFatoGerador >= extincao && informados.length) throw erroCampo(`Os seguintes campos não podem ser informados a partir de ${extincao}: ${informados.sort().join(", ")}`);
}

function base(e: Mercadoria, parcelas: typeof PARCELAS_IS) {
  const somar = (campos: readonly string[]): Decimal => campos.reduce((total, campo) => total.mais(ler(e, campo)), Decimal.ZERO);
  const baseCalculo = somar(parcelas.integra).menos(somar(parcelas.naoIntegra));
  if (baseCalculo.sinal() < 0) throw erroCampo(NEGATIVA);
  return { baseCalculo: numeroExato(baseCalculo) };
}

export function calcularIsMercadorias(e: Mercadoria) {
  if (e.anoFatoGerador < 2027) throw erroCampo("Para IS, o ano do fato gerador deve ser 2027 ou superior");
  vigencia(e, [["ICMS", "icms"], ["ISS", "iss"]], 2033);
  return base(e, PARCELAS_IS);
}

export function calcularCibsMercadorias(e: Mercadoria) {
  if (e.anoFatoGerador < 2026) throw erroCampo("Para CBS/IBS, o ano do fato gerador deve ser 2026 ou superior");
  vigencia(e, [["PIS", "pis"], ["PIS Importação", "pisImportacao"], ["COFINS", "cofins"], ["COFINS Importação", "cofinsImportacao"]], 2027);
  vigencia(e, [["ICMS", "icms"], ["ISS", "iss"]], 2033);
  return base(e, PARCELAS_CIBS);
}
