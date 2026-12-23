import { Calculadora } from "@bertoluchi/reforma-tributaria/catalogo";

const calculadora = new Calculadora();

export function procurar(consulta: string, data: string) {
  return {
    ncm: calculadora.buscarNcm(consulta, data).filter((achado) => achado.codigo.length === 8),
    nbs: calculadora.buscarNbs(consulta, data).filter((achado) => achado.codigo.length === 9),
  };
}
