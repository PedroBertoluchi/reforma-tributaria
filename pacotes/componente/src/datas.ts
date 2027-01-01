export const PRIMEIRA_DATA = "2026-01-01";
export const INICIO_DA_CBS = "2027-01-01";
export const PRIMEIRO_ANO_DA_CBS = 2027;
export const PRIMEIRO_ANO_DAS_ALIQUOTAS_INFORMADAS = 2028;
export const INICIO_DAS_ALIQUOTAS_INFORMADAS = "2028-01-01";
export const ANO_DO_IBS_POR_LOCAL = 2029;

export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formato.format(agora);
}

export function dataValida(data: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const meioDia = new Date(data + "T12:00:00Z");
  return !Number.isNaN(meioDia.getTime()) && meioDia.toISOString().slice(0, 10) === data;
}

export const dataCalculavel = (data: string): boolean => dataValida(data) && data >= PRIMEIRA_DATA;

export const dataBr = (data: string): string => data.split("-").reverse().join("/");
