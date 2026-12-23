import { Decimal } from "./decimal.js";
import { ErroDeCalculo, formatar } from "./erros.js";

export interface Nucleo {
  erros: {
    excecoes: Record<string, { mensagens: Record<string, string>; status: number }>;
    problemas: { excecao: string; titulo: string; caminho: string }[];
  };
  tabelas: Record<string, { colunas: string[]; linhas: unknown[][] }>;
}

export type Linha = Record<string, any>;

export const vigente = (l: Linha, data: string): boolean => l["inicio"] <= data && (l["fim"] === null || data <= l["fim"]);

export class Base {
  private readonly cacheLinhas = new Map<string, Linha[]>();
  private readonly cacheIndices = new Map<string, Map<unknown, Linha[]>>();

  constructor(readonly nucleo: Nucleo) {}

  linhas(tabela: string): Linha[] {
    let r = this.cacheLinhas.get(tabela);
    if (!r) {
      const t = this.nucleo.tabelas[tabela];
      if (!t) throw new Error(`Tabela ausente: ${tabela}`);
      r = t.linhas.map((v) => Object.fromEntries(t.colunas.map((c, i) => [c, v[i]])));
      this.cacheLinhas.set(tabela, r);
    }
    return r;
  }

  por(tabela: string, campo: string, chave: unknown): Linha[] {
    const nome = `${tabela}.${campo}`;
    let indice = this.cacheIndices.get(nome);
    if (!indice) {
      indice = new Map();
      for (const l of this.linhas(tabela)) {
        const grupo = indice.get(l[campo]);
        if (grupo) grupo.push(l);
        else indice.set(l[campo], [l]);
      }
      this.cacheIndices.set(nome, indice);
    }
    return indice.get(chave) ?? [];
  }

  um(tabela: string, campo: string, chave: unknown, data?: string): Linha | undefined {
    return this.por(tabela, campo, chave).find((l) => data === undefined || vigente(l, data));
  }

  erro(nome: string, ...args: unknown[]): ErroDeCalculo {
    return this.erroCom(nome, "MESSAGE", ...args);
  }

  erroCom(nome: string, chave: string, ...args: unknown[]): ErroDeCalculo {
    const e = this.nucleo.erros.excecoes[nome + "Exception"];
    if (!e) return new ErroDeCalculo(nome, nome, 500);
    const modelo = e.mensagens[chave] ?? Object.values(e.mensagens)[0] ?? "";
    return new ErroDeCalculo(nome, formatar(modelo, args), e.status);
  }

  problema(codigo: string): { titulo: string; caminho: string } {
    const p = this.nucleo.erros.problemas.find((x) => x.excecao === codigo + "Exception");
    return p ?? { titulo: "Erro de sistema não previsto", caminho: "erro-de-sistema-nao-previsto" };
  }

  decimal(v: unknown): Decimal {
    return Decimal.de(String(v));
  }
}
