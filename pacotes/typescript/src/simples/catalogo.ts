import { SIMPLES } from "../gerado/simples.js";
import { erroInterno } from "../nucleo/erros.js";
import type { LinhaTipoDfe } from "../nucleo/linhas.js";
import { Tabelas, vigente, type Nucleo, type TabelasDoMotor } from "../nucleo/tabelas.js";
import type { ErroDeItem } from "../tipos.js";
import type { LinhasDoSimples } from "./linhas.js";
import type { MotivoNaoCalculo } from "./tipos.js";

const URL_DE_ERRO = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

interface Dados {
  regras: { enumeracoes: Record<string, Record<string, string>[]> };
  tabelas: Nucleo["tabelas"];
}

export function recente<T extends { inicio: string }>(linhas: T[]): T | undefined {
  let escolhida: T | undefined;
  for (const linha of linhas) if (!escolhida || linha.inicio > escolhida.inicio) escolhida = linha;
  return escolhida;
}

export const tiposDfeVigentes = (tabelas: TabelasDoMotor, tpDoc: number, data: string): LinhaTipoDfe[] =>
  tabelas.por("tiposDfe", "tipo", tpDoc).filter((tipo) => vigente(tipo, data));

export class Catalogo extends Tabelas<LinhasDoSimples> {
  private readonly enumeracoes: Dados["regras"]["enumeracoes"];

  constructor({ regras, tabelas }: Dados) {
    super(tabelas);
    this.enumeracoes = regras.enumeracoes;
  }

  vigentes<T extends keyof LinhasDoSimples>(tabela: T, data: string): LinhasDoSimples[T][] {
    return this.linhas(tabela).filter((linha) => vigente(linha, data));
  }

  erro(codigo: string, ponteiro: string, detalhe: string): ErroDeItem {
    const title = this.enumerado("CodigoValidacaoSimples", "code", codigo, "titulo");
    return { type: URL_DE_ERRO + codigo, title, code: codigo, pointer: ponteiro, detail: detalhe };
  }

  global(codigo: string, campo: string, detalhe: string): ErroDeItem {
    return this.erro(codigo, `#/${campo}`, detalhe);
  }

  motivo(nome: string, argumentos: string[] = []): MotivoNaoCalculo {
    const modelo = this.enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase");
    const [inicio = "", ...partes] = modelo.split("%s");
    const descricao = partes.reduce((texto, parte, i) => texto + (argumentos[i] ?? "null") + parte, inicio);
    return { codigo: nome, descricao };
  }

  private enumerado(enumeracao: string, chave: string, valor: string, campo: string): string {
    const cadastrado = this.enumeracoes[enumeracao]?.find((entrada) => entrada[chave] === valor)?.[campo];
    if (!cadastrado) throw erroInterno(`Código sem cadastro em ${enumeracao}: ${valor}`);
    return cadastrado;
  }
}

let embutido: Catalogo | undefined;

export const catalogoSimples = (): Catalogo => (embutido ??= new Catalogo(JSON.parse(SIMPLES) as Dados));
