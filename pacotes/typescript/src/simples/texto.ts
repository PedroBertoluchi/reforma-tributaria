const BRANCO = /^\p{White_Space}*$/u;

export const branco = (texto: string): boolean => BRANCO.test(texto);

export function aparado(texto: string): string {
  let inicio = 0;
  let fim = texto.length;
  while (inicio < fim && texto.charCodeAt(inicio) <= 32) inicio++;
  while (fim > inicio && texto.charCodeAt(fim - 1) <= 32) fim--;
  return texto.slice(inicio, fim);
}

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
