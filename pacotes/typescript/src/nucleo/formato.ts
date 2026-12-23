import { Decimal } from "./decimal.js";

export const valorFiscal = (v: Decimal): Decimal => v.comEscala(2);
export const aliquotaPublicada = (v: Decimal): Decimal => v.comEscala(4);
export const paraFracao = (v: Decimal): Decimal => v.pontoEsquerda(2);
export const paraPercentual = (v: Decimal): Decimal => v.pontoDireita(2);
export const moeda = (v: Decimal): string => v.comEscala(2).textoPlano();

export function aliquota(valor: Decimal): string {
  let enxuta = valor.comEscala(4).semZeros();
  if (enxuta.escala < 2) enxuta = enxuta.comEscala(2);
  return enxuta.textoPlano();
}

export function quantidade(valor: Decimal): string {
  const enxuta = valor.semZeros();
  return enxuta.escala <= 0 ? enxuta.textoPlano() : valor.comEscala(4).textoPlano();
}

function brasileiro(texto: string): string {
  const [inteiro = "", fracao] = texto.split(".");
  const sinal = inteiro.startsWith("-") ? "-" : "";
  const agrupado = inteiro.slice(sinal.length).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return sinal + agrupado + (fracao === undefined ? "" : "," + fracao);
}

export const moedaBr = (v: Decimal | null | undefined): string => brasileiro(moeda(v ?? Decimal.ZERO));
export const percentualBr = (v: Decimal | null | undefined): string => brasileiro(aliquota(v ?? Decimal.ZERO));

function publicarDecimal(valor: Decimal, campo: string): string {
  if (valor.sinal() < 0) throw new RangeError("Números negativos não são permitidos");
  if (campo[0] === "v") return moeda(valor);
  if (campo[0] === "q") return quantidade(valor);
  return aliquota(valor);
}

function publicarCampo(valor: unknown, campo: string): unknown {
  if (valor instanceof Decimal) return publicarDecimal(valor, campo);
  if (Array.isArray(valor)) return valor.map((item) => publicarCampo(item, ""));
  if (valor === null || typeof valor !== "object") return valor;
  const saida: Record<string, unknown> = {};
  for (const [nome, filho] of Object.entries(valor)) {
    if (filho !== null && filho !== undefined) saida[nome] = publicarCampo(filho, nome);
  }
  return saida;
}

export const publicar = <T>(arvore: unknown): T => publicarCampo(arvore, "") as T;
