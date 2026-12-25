import { Decimal } from "../nucleo/decimal.js";
import type { NumeroExato } from "../tipos.js";

const CASAS_DO_DOUBLE = 324;
const bruto = JSON as { rawJSON?: (texto: string) => { readonly rawJSON: string } };

export function numeroExato(valor: Decimal): NumeroExato {
  const texto = valor.textoPlano();
  const numero = Number(texto);
  if (Number.isFinite(numero) && Decimal.de(String(numero), CASAS_DO_DOUBLE).comparar(valor) === 0) return numero;
  return bruto.rawJSON ? bruto.rawJSON(texto) : texto;
}
