import type { Tipo } from "./motor.js";

const agrupar = (inteiro: string): string => inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function mascararValor(digitado: string): string {
  let limpo = digitado.replace(/[^\d,.]/g, "");
  const virgula = limpo.lastIndexOf(",");
  if (virgula >= 0 && limpo.lastIndexOf(".") > virgula) {
    limpo = limpo
      .replace(/,/g, "")
      .replace(/\.(?=.*\.)/g, "")
      .replace(".", ",");
  } else if (virgula < 0 && /^\d+\.\d{1,2}$/.test(limpo)) {
    limpo = limpo.replace(".", ",");
  }
  limpo = limpo.replace(/\./g, "");
  const separador = limpo.indexOf(",");
  const antes = separador < 0 ? limpo : limpo.slice(0, separador);
  const inteiro = antes.replace(/^0+(?=\d)/, "").slice(0, 13);
  if (separador < 0) return agrupar(inteiro);
  return (
    agrupar(inteiro || "0") +
    "," +
    limpo
      .slice(separador + 1)
      .replace(/,/g, "")
      .slice(0, 2)
  );
}

export interface ValorDigitado {
  texto: string;
  virgulaDePonto: boolean;
}

export function digitarValor(anterior: ValorDigitado, texto: string, cursor: number, colado: boolean): ValorDigitado {
  const fim = texto.slice(cursor);
  const cabe = (inicio: string): boolean =>
    inicio.length + fim.length <= anterior.texto.length &&
    anterior.texto.startsWith(inicio) &&
    anterior.texto.endsWith(fim);
  const inicio = texto.slice(0, Math.max(0, cursor - 1));
  const digitouUma = !colado && cursor > 0 && cabe(inicio) && !cabe(texto.slice(0, cursor));
  const tecla = digitouUma ? texto[cursor - 1] : null;
  if (tecla === null && (colado || !cabe(texto.slice(0, cursor)))) {
    return { texto: mascararValor(texto), virgulaDePonto: false };
  }
  const semMilhar = texto.replace(/\./g, "");
  if (tecla === ".") {
    if (semMilhar.includes(",")) {
      return { texto: mascararValor(semMilhar), virgulaDePonto: anterior.virgulaDePonto };
    }
    const comVirgula = inicio.replace(/\./g, "") + "," + fim.replace(/\./g, "");
    return { texto: mascararValor(comVirgula), virgulaDePonto: true };
  }
  if (tecla !== null && anterior.virgulaDePonto && /^\d+,\d{3}$/.test(semMilhar)) {
    return { texto: mascararValor(semMilhar.replace(",", "")), virgulaDePonto: false };
  }
  return { texto: mascararValor(semMilhar), virgulaDePonto: anterior.virgulaDePonto && semMilhar.includes(",") };
}

export function lerQuantidade(digitado: string): string | null {
  const aparado = digitado.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d{1,4})?$/.test(aparado)) return aparado.replace(/\./g, "").replace(",", ".");
  return /^\d+([.,]\d{1,4})?$/.test(aparado) ? aparado.replace(",", ".") : null;
}

export const dinheiroValido = (digitado: string): boolean =>
  /^(R\$\s*)?(\d{1,3}(\.\d{3})+|\d+)([.,]\d{1,2})?$/.test(digitado.trim());

export function lerValor(digitado: string): string | null {
  const mascarado = mascararValor(digitado).replace(/\./g, "");
  if (!mascarado) return null;
  const [inteiro = "0", fracao = ""] = mascarado.split(",");
  return inteiro + "." + (fracao + "00").slice(0, 2);
}

export function lerTaxa(digitado: string): string | null {
  const taxa = digitado.trim().replace("%", "").replace(",", ".").trim();
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(taxa)) return null;
  return Number(taxa) <= 100 ? taxa : null;
}

export function decimalBr(texto: string): string {
  const [inteiro = "0", fracao] = texto.split(".");
  return agrupar(inteiro) + (fracao === undefined ? "" : "," + fracao);
}

export const moedaBr = (texto: string): string => "R$ " + decimalBr(deCentavos(centavos(texto)));

export function percentualBr(texto: string): string {
  const limpo = texto.includes(".") ? texto.replace(/0+$/, "").replace(/\.$/, "") : texto;
  return decimalBr(limpo || "0") + "%";
}

export function centavos(texto: string): bigint {
  const [inteiro = "0", fracao = ""] = texto.split(".");
  return BigInt(inteiro || "0") * 100n + BigInt((fracao + "00").slice(0, 2));
}

export function deCentavos(total: bigint): string {
  const digitos = total.toString().padStart(3, "0");
  return digitos.slice(0, -2) + "." + digitos.slice(-2);
}

export const somar = (...valores: string[]): string =>
  deCentavos(valores.reduce((soma, valor) => soma + centavos(valor), 0n));

export function percentualDe(parte: string, todo: string): string {
  const base = centavos(todo);
  if (base === 0n) return "0.00";
  return deCentavos((centavos(parte) * 10000n + base / 2n) / base);
}

export function falar(valor: string): string {
  const total = centavos(valor);
  const reais = total / 100n;
  const resto = total % 100n;
  const emReais = reais + (reais === 1n ? " real" : " reais");
  return resto === 0n ? emReais : emReais + " e " + resto + (resto === 1n ? " centavo" : " centavos");
}

export function formatarCodigo(tipo: Tipo | null, codigo: string): string {
  if (tipo === "ncm" && codigo.length === 8) {
    return [codigo.slice(0, 4), codigo.slice(4, 6), codigo.slice(6)].join(".");
  }
  if (tipo === "nbs" && codigo.length === 9) {
    return [codigo[0], codigo.slice(1, 5), codigo.slice(5, 7), codigo.slice(7)].join(".");
  }
  return codigo;
}

/** "NCM 1006.30.21" ou "NBS 1.2201.12.00"; vazio quando o item não tem código. */
export function nomearCodigo(tipo: Tipo | null, codigo: string): string {
  const formatado = formatarCodigo(tipo, codigo);
  return tipo && formatado !== codigo ? tipo.toUpperCase() + " " + formatado : "";
}
