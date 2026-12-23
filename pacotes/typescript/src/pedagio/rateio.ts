import { Decimal } from "../nucleo/decimal.js";

const CENTAVO = Decimal.criar(1n, 2);

export function ratear(exatas: Decimal[]): Decimal[] {
  const total = exatas.reduce((s, v) => s.mais(v), Decimal.ZERO).comEscala(2);
  const parcelas = exatas.map((v) => v.comEscala(2, "baixo"));
  const restos = exatas.map((v, i) => v.menos(parcelas[i]!));
  const ordem = exatas.map((_, i) => i).sort((a, b) => restos[b]!.comparar(restos[a]!));
  const distribuido = parcelas.reduce((s, v) => s.mais(v), Decimal.ZERO);
  const faltantes = total.menos(distribuido).comEscala(2).valor;
  for (let k = 0; BigInt(k) < faltantes; k++) {
    const i = ordem[k % ordem.length]!;
    parcelas[i] = parcelas[i]!.mais(CENTAVO);
  }
  return parcelas;
}
