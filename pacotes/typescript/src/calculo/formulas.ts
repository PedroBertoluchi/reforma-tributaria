import { avaliar } from "../nucleo/avaliador.js";
import { Decimal } from "../nucleo/decimal.js";

export type Variaveis = Record<string, Decimal | undefined>;

export const AUSENTES: Variaveis = {
  aliquotaPadraoOuReferencia: undefined,
  aliquotaReferencia: undefined,
  aliquotaAdValorem: undefined,
  aliquotaAdRem: undefined,
  ajuste: undefined,
  redutor: undefined,
};

export const temExpressao = (expressao: string | null): expressao is string => Boolean(expressao?.trim());

export function avaliarFormula(formula: string, variaveis: Variaveis): Decimal {
  const valores = Object.entries(variaveis).map(([nome, valor]) => [nome, valor ?? Decimal.ZERO] as const);
  return avaliar(formula, new Map(valores));
}

export const naoNegativo = (valor: Decimal): Decimal => (valor.sinal() < 0 ? Decimal.ZERO : valor);
