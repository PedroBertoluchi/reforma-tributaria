import { aparado } from "../nucleo/entrada.js";

const BRANCO = /^\p{White_Space}*$/u;

export const branco = (texto: string): boolean => BRANCO.test(texto);

export { aparado };

export function inteiro(texto: string): number | undefined {
  const limpo = aparado(texto);
  if (!/^[+-]?\d+$/.test(limpo)) return undefined;
  const lido = Number(limpo);
  return lido >= -2147483648 && lido <= 2147483647 ? lido : undefined;
}

export const informado = (texto: string | undefined): string | undefined =>
  texto === undefined || branco(texto) ? undefined : texto;

export function numero(texto: string | undefined): number | undefined {
  const lido = informado(texto);
  return lido === undefined ? undefined : inteiro(lido);
}

export const cru = (texto: string | undefined): string => texto ?? "null";

export const ouNulo = (valor: number | undefined): string => (valor === undefined ? "null" : String(valor));

export function semAusentes<T extends object>(objeto: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined)) as T;
}
