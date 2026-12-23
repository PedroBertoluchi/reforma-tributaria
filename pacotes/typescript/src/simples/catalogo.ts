import { SIMPLES } from "../gerado/simples.js";
import { Base, vigente, type Linha, type Nucleo } from "../nucleo/tabelas.js";
import type { ErroSimples, MotivoNaoCalculo } from "./tipos.js";

const URL_DE_ERRO = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

interface Dados {
  regras: { enumeracoes: Record<string, Record<string, string>[]> };
  tabelas: Nucleo["tabelas"];
}

export const coluna = (l: Linha, nome: string): string => String(l[nome] ?? "");

export function recente(linhas: Linha[]): Linha | undefined {
  let melhor: Linha | undefined;
  for (const l of linhas) if (!melhor || coluna(l, "inicio") > coluna(melhor, "inicio")) melhor = l;
  return melhor;
}

export class Catalogo {
  private readonly dados: Base;
  private readonly enumeracoes: Dados["regras"]["enumeracoes"];

  constructor({ regras, tabelas }: Dados) {
    this.enumeracoes = regras.enumeracoes;
    this.dados = new Base({ erros: { excecoes: {}, problemas: [] }, tabelas });
  }

  linhas(tabela: string): Linha[] {
    return this.dados.linhas(tabela);
  }

  vigentes(tabela: string, data: string): Linha[] {
    return this.linhas(tabela).filter((l) => vigente(l, data));
  }

  private enumerado(enumeracao: string, chave: string, valor: string, campo: string): string {
    return this.enumeracoes[enumeracao]?.find((i) => i[chave] === valor)?.[campo] ?? "";
  }

  erro(codigo: string, ponteiro: string, detalhe: string): ErroSimples {
    const title = this.enumerado("CodigoValidacaoSimples", "code", codigo, "titulo");
    return { type: URL_DE_ERRO + codigo, title, code: codigo, pointer: ponteiro, detail: detalhe };
  }

  global(codigo: string, campo: string, detalhe: string): ErroSimples {
    return this.erro(codigo, `#/${campo}`, detalhe);
  }

  motivo(nome: string, argumentos: string[] = []): MotivoNaoCalculo {
    const [inicio = "", ...partes] = this.enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase").split("%s");
    return { codigo: nome, descricao: partes.reduce((texto, parte, i) => texto + (argumentos[i] ?? "null") + parte, inicio) };
  }
}

let embutido: Catalogo | undefined;

export const catalogoSimples = (): Catalogo => (embutido ??= new Catalogo(JSON.parse(SIMPLES) as Dados));
