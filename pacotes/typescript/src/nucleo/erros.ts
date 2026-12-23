export class ErroDeCalculo extends Error {
  readonly status: number;
  readonly codigo: string;
  constructor(codigo: string, mensagem: string, status: number) {
    super(mensagem);
    this.name = "ErroDeCalculo";
    this.codigo = codigo;
    this.status = status;
  }
}

export function formatar(modelo: string, args: readonly unknown[]): string {
  let i = 0;
  return modelo.replace(/%[sd]/g, () => String(args[i++] ?? null));
}

export const erroCampo = (mensagem: string): ErroDeCalculo => new ErroDeCalculo("CampoInvalido", mensagem, 400);
export const erroInterno = (mensagem: string): ErroDeCalculo => new ErroDeCalculo("ErroInterno", mensagem, 500);
export const erroGenerico = (mensagem: string): ErroDeCalculo => new ErroDeCalculo("ErroGenericoValidacao", mensagem, 422);
