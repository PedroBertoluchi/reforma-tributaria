export const ANO_DA_CBS_PLENA = 2027;
export const ANO_DAS_ALIQUOTAS_NOMINAIS = 2028;
export const INICIO_DA_REDISTRIBUICAO_DA_COMPRA = "2027-03-01";
export const ANO_DO_FIM_DO_ICMS = 2033;

export const anoDe = (data: string): number => Number(data.slice(0, 4));

const FORMATO_DE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS_DO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** AAAA-MM-DD de um dia que existe no calendário. */
export function dataValida(texto: string): boolean {
  if (!FORMATO_DE_DATA.test(texto)) return false;
  const ano = anoDe(texto);
  const mes = Number(texto.slice(5, 7));
  const dia = Number(texto.slice(8, 10));
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= (mes === 2 && !bissexto ? 28 : DIAS_DO_MES[mes - 1]!);
}
