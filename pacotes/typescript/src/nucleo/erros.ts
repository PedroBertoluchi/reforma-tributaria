export interface Problema {
  titulo: string;
  caminho: string;
}

export const ERRO_NAO_PREVISTO: Problema = {
  titulo: "Erro de sistema não previsto",
  caminho: "erro-de-sistema-nao-previsto",
};
export const MENSAGEM_INESPERADA = "Erro inesperado";

/** Falha de cálculo; `codigo` é o nome da exceção no serviço oficial e `status`, o HTTP equivalente. */
export class ErroDeCalculo extends Error {
  readonly status: number;
  readonly codigo: string;
  constructor(codigo: string, mensagem: string, status: number, opcoes?: ErrorOptions) {
    super(mensagem, opcoes);
    this.name = "ErroDeCalculo";
    this.codigo = codigo;
    this.status = status;
  }
}

export function formatar(modelo: string, args: readonly unknown[]): string {
  let proximo = 0;
  return modelo.replace(/%[sd]/g, () => String(args[proximo++] ?? null));
}

export const erroCampo = (mensagem: string, opcoes?: ErrorOptions): ErroDeCalculo =>
  new ErroDeCalculo("CampoInvalido", mensagem, 400, opcoes);
export const erroInterno = (mensagem: string, opcoes?: ErrorOptions): ErroDeCalculo =>
  new ErroDeCalculo("ErroInterno", mensagem, 500, opcoes);
export const erroGenerico = (mensagem: string): ErroDeCalculo =>
  new ErroDeCalculo("ErroGenericoValidacao", mensagem, 422);
export const referenciaNula = (): TypeError => new TypeError();
