import { Decimal } from "./decimal.js";

export const valorFiscal = (v: Decimal): Decimal => v.comEscala(2);
export const aliquotaPublicada = (v: Decimal): Decimal => v.comEscala(4);
export const paraFracao = (v: Decimal): Decimal => v.pontoEsquerda(2);
export const paraPercentual = (v: Decimal): Decimal => v.pontoDireita(2);
export const moeda = (v: Decimal): string => v.comEscala(2).simples();

export function aliquota(v: Decimal): string {
  let r = v.comEscala(4).semZeros();
  if (r.escala < 2) r = r.comEscala(2);
  return r.simples();
}

export function quantidade(v: Decimal): string {
  const s = v.semZeros();
  return s.escala <= 0 ? s.simples() : v.comEscala(4).simples();
}

function brasileiro(texto: string): string {
  const [inteiro = "", fracao] = texto.split(".");
  const sinal = inteiro.startsWith("-") ? "-" : "";
  const agrupado = inteiro.slice(sinal.length).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return sinal + agrupado + (fracao === undefined ? "" : "," + fracao);
}

export const moedaBr = (v: Decimal | null | undefined): string => brasileiro(moeda(v ?? Decimal.ZERO));
export const percentualBr = (v: Decimal | null | undefined): string => brasileiro(aliquota(v ?? Decimal.ZERO));

export function publicar(no: unknown, campo = ""): unknown {
  if (no instanceof Decimal) {
    if (no.sinal() < 0) throw new RangeError("Números negativos não são permitidos");
    if (campo[0] === "v") return moeda(no);
    if (campo[0] === "q") return quantidade(no);
    return aliquota(no);
  }
  if (Array.isArray(no)) return no.map((x) => publicar(x));
  if (no === null || typeof no !== "object") return no;
  const saida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(no)) if (v !== null && v !== undefined) saida[k] = publicar(v, k);
  return saida;
}
