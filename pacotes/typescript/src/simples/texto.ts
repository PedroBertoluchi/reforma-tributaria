const BRANCO = /^\p{White_Space}*$/u;

export const branco = (t: string): boolean => BRANCO.test(t);

export function aparado(t: string): string {
  let inicio = 0;
  let fim = t.length;
  while (inicio < fim && t.charCodeAt(inicio) <= 32) inicio++;
  while (fim > inicio && t.charCodeAt(fim - 1) <= 32) fim--;
  return t.slice(inicio, fim);
}

export function inteiro(t: string): number | undefined {
  const s = aparado(t);
  if (!/^[+-]?\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= -2147483648 && n <= 2147483647 ? n : undefined;
}

export const informado = (v: string | undefined): string | undefined => (v === undefined || branco(v) ? undefined : v);

export function numero(v: string | undefined): number | undefined {
  const t = informado(v);
  return t === undefined ? undefined : inteiro(t);
}

export const cru = (v: string | undefined): string => v ?? "null";

export const ouNulo = (v: number | undefined): string => (v === undefined ? "null" : String(v));

export function semAusentes<T extends object>(o: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
