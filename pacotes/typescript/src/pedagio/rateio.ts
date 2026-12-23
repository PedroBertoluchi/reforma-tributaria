import { Decimal } from "../nucleo/decimal.js";

const CENTAVO = Decimal.criar(1n, 2);

export function ratear(exatas: Decimal[]): Decimal[] {
  const total = Decimal.somar(exatas).comEscala(2);
  const parcelas = exatas.map((exata) => exata.comEscala(2, "baixo"));
  const restos = exatas.map((exata, i) => exata.menos(parcelas[i]!));
  const porMaiorResto = exatas.map((_, i) => i).sort((a, b) => restos[b]!.comparar(restos[a]!));
  const faltantes = total.menos(Decimal.somar(parcelas)).comEscala(2).valor;
  for (let centavo = 0; BigInt(centavo) < faltantes; centavo++) {
    const i = porMaiorResto[centavo % porMaiorResto.length]!;
    parcelas[i] = parcelas[i]!.mais(CENTAVO);
  }
  return parcelas;
}
