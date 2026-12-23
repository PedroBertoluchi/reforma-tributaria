import { Decimal } from "./decimal.js";
import { ERRO_NAO_PREVISTO, ErroDeCalculo, formatar, type Problema } from "./erros.js";
import type { LinhasDoMotor, Vigencia } from "./linhas.js";

export interface Nucleo {
  erros: {
    excecoes: Record<string, { mensagens: Record<string, string>; status: number }>;
    problemas: { excecao: string; titulo: string; caminho: string }[];
  };
  tabelas: Record<string, { colunas: string[]; linhas: unknown[][] }>;
}

type Excecoes = Nucleo["erros"]["excecoes"];
type Problemas = Nucleo["erros"]["problemas"];

const MENSAGEM_PADRAO = "MESSAGE";
const SUFIXO_DE_EXCECAO = "Exception";

export const vigente = ({ inicio, fim }: Partial<Vigencia>, data: string): boolean =>
  inicio! <= data && (fim === null || data <= fim!);

function conferirTabelas(tabelas: Nucleo["tabelas"], modelo: Nucleo["tabelas"]): void {
  for (const [nome, { colunas: exigidas }] of Object.entries(modelo)) {
    const tabela = tabelas[nome];
    if (!tabela) throw new TypeError(`Tabela ausente: ${nome}`);
    const ausente = exigidas.find((coluna) => !tabela.colunas.includes(coluna));
    if (ausente) throw new TypeError(`Tabela ${nome} sem a coluna ${ausente}`);
    const inteira = (valores: unknown) => Array.isArray(valores) && valores.length === tabela.colunas.length;
    if (!tabela.linhas.every(inteira)) throw new TypeError(`Tabela malformada: ${nome}`);
  }
}

function conferirExcecoes(excecoes: Excecoes, modelo: Excecoes): void {
  for (const [nome, { mensagens }] of Object.entries(modelo)) {
    const excecao = excecoes[nome];
    if (!excecao) throw new TypeError(`Exceção ausente: ${nome}`);
    if (typeof excecao.status !== "number") throw new TypeError(`Exceção ${nome} sem status`);
    const ausente = Object.keys(mensagens).find((chave) => typeof excecao.mensagens?.[chave] !== "string");
    if (ausente) throw new TypeError(`Exceção ${nome} sem a mensagem ${ausente}`);
  }
}

function conferirProblemas(problemas: Problemas, modelo: Problemas): void {
  const completos = problemas.filter(({ titulo, caminho }) => titulo && caminho);
  const presentes = new Set(completos.map(({ excecao }) => excecao));
  const ausente = modelo.find(({ excecao }) => !presentes.has(excecao));
  if (ausente) throw new TypeError(`Problema ausente: ${ausente.excecao}`);
}

export function conferirNucleo({ erros, tabelas }: Nucleo, modelo: Nucleo): void {
  if (!erros?.excecoes || !erros.problemas || !tabelas) throw new TypeError("Núcleo sem `erros` ou `tabelas`");
  conferirTabelas(tabelas, modelo.tabelas);
  conferirExcecoes(erros.excecoes, modelo.erros.excecoes);
  conferirProblemas(erros.problemas, modelo.erros.problemas);
}

export class Tabelas<L> {
  private readonly cacheLinhas = new Map<string, unknown[]>();
  private readonly cacheIndices = new Map<string, Map<unknown, unknown[]>>();

  constructor(private readonly brutas: Nucleo["tabelas"]) {}

  linhas<T extends keyof L & string>(tabela: T): L[T][] {
    let linhas = this.cacheLinhas.get(tabela) as L[T][] | undefined;
    if (!linhas) {
      const bruta = this.brutas[tabela];
      if (!bruta) throw new Error(`Tabela ausente: ${tabela}`);
      const { colunas } = bruta;
      linhas = bruta.linhas.map((valores) => Object.fromEntries(colunas.map((nome, i) => [nome, valores[i]])) as L[T]);
      this.cacheLinhas.set(tabela, linhas);
    }
    return linhas;
  }

  por<T extends keyof L & string, C extends keyof L[T] & string>(
    tabela: T,
    campo: C,
    chave: L[T][C] | undefined,
  ): L[T][] {
    const nome = `${tabela}.${campo}`;
    let indice = this.cacheIndices.get(nome) as Map<unknown, L[T][]> | undefined;
    if (!indice) {
      indice = new Map();
      for (const linha of this.linhas(tabela)) {
        const grupo = indice.get(linha[campo]);
        if (grupo) grupo.push(linha);
        else indice.set(linha[campo], [linha]);
      }
      this.cacheIndices.set(nome, indice);
    }
    return indice.get(chave) ?? [];
  }

  um<T extends keyof L & string, C extends keyof L[T] & string>(
    tabela: T,
    campo: C,
    chave: L[T][C] | undefined,
    data?: string,
  ): L[T] | undefined {
    const linhas = this.por(tabela, campo, chave);
    return linhas.find((linha) => data === undefined || vigente(linha as Partial<Vigencia>, data));
  }
}

export class TabelasDoMotor extends Tabelas<LinhasDoMotor> {
  constructor(readonly nucleo: Nucleo) {
    super(nucleo.tabelas);
  }

  erro(nome: string, ...args: unknown[]): ErroDeCalculo {
    return this.erroCom(nome, MENSAGEM_PADRAO, ...args);
  }

  erroCom(nome: string, chave: string, ...args: unknown[]): ErroDeCalculo {
    const excecao = this.nucleo.erros.excecoes[nome + SUFIXO_DE_EXCECAO];
    if (!excecao) return new ErroDeCalculo(nome, nome, 500);
    const modelo = excecao.mensagens[chave] ?? Object.values(excecao.mensagens)[0] ?? nome;
    return new ErroDeCalculo(nome, formatar(modelo, args), excecao.status);
  }

  problema(codigo: string): Problema {
    const excecao = codigo + SUFIXO_DE_EXCECAO;
    return this.nucleo.erros.problemas.find((problema) => problema.excecao === excecao) ?? ERRO_NAO_PREVISTO;
  }

  decimal(valor: unknown): Decimal {
    return Decimal.de(String(valor));
  }
}
