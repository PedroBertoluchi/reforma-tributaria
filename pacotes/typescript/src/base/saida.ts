import { Decimal } from "../nucleo/decimal.js";

const bruto = JSON as { rawJSON?: (texto: string) => unknown };

export function numeroExato(d: Decimal): unknown {
  const texto = d.simples();
  const n = Number(texto);
  if (Number.isFinite(n) && Decimal.de(String(n)).comparar(d) === 0) return n;
  return bruto.rawJSON ? bruto.rawJSON(texto) : texto;
}
