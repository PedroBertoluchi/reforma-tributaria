export const TITULO_DO_RECIBO = "Imposto nesta venda";

export interface Opcao {
  valor: string;
  rotulo: string;
}

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function partesDaData(data: string): { ano: string; mes: string; dia: string } {
  const [ano = "", mes = "", dia = ""] = data.split("-");
  return { ano, mes: MESES[Number(mes) - 1] ?? "", dia };
}

export function diaPorExtenso(data: string): string {
  const { mes, dia } = partesDaData(data);
  return (dia === "01" ? "1º" : String(Number(dia))) + " de " + mes;
}

export function aPartirDe(data: string): string {
  const { ano, mes, dia } = partesDaData(data);
  return "A partir de " + (dia === "01" ? mes : diaPorExtenso(data)) + " de " + ano;
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export const comMaiuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);

export function limparDescricao(texto: string): string {
  return texto
    .replace(/<[^>]*>/g, "")
    .replace(/^[\s\-\u2013]+/, "")
    .replace(/[\s.:;]+$/, "")
    .trim();
}
