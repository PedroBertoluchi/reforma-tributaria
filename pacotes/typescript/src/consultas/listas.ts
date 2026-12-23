import { ufPorSigla } from "../calculo/local.js";
import { cstDe } from "../calculo/situacoes.js";
import { NOMES } from "../gerado/nomes.js";
import { ordinal } from "../nucleo/ordem.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { exigirData } from "./datas.js";

/** Município com o código do IBGE; sem `nome` quando é de uma base própria e o pacote não o conhece. */
export interface Municipio {
  codigo: number;
  nome?: string;
}

/** Classificação tributária (cClassTrib) com a CST e a vigência. */
export interface Classificacao {
  codigo: string;
  cst: string;
  descricao?: string;
  tipoAliquota: string;
  nomenclatura: string | null;
  inicio: string;
  fim: string | null;
}

/** Situação tributária (CST) com os grupos que ela admite no documento fiscal. */
export interface Situacao {
  cst: string;
  descricao?: string;
  gIBSCBS: boolean;
  gIBSCBSMono: boolean;
  gRed: boolean;
  gDif: boolean;
  gTransfCred: boolean;
  gCredPresIBSZFM: boolean;
  gAjusteCompet: boolean;
  inicio: string;
  fim: string | null;
}

type Nomes = Record<"municipios" | "classificacoes" | "situacoes", [number, string][]>;

const mapas = new Map<keyof Nomes, Map<number, string>>();
let nomes: Nomes | undefined;

function nomeDe(grupo: keyof Nomes, chave: number): string | undefined {
  let mapa = mapas.get(grupo);
  if (!mapa) mapas.set(grupo, (mapa = new Map((nomes ??= JSON.parse(NOMES) as Nomes)[grupo])));
  return mapa.get(chave);
}

function descricaoDe(grupo: keyof Nomes, chave: number): { descricao?: string } {
  const descricao = nomeDe(grupo, chave);
  return descricao === undefined ? {} : { descricao };
}

export function municipios(tabelas: TabelasDoMotor, uf: string): Municipio[] {
  const codigoUf = ufPorSigla(tabelas, uf);
  if (codigoUf === undefined) throw tabelas.erro("UfNaoEncontrada", uf);
  const emPortugues = new Intl.Collator("pt-BR");
  return tabelas
    .por("municipios", "uf", codigoUf)
    .map(({ codigo }): Municipio => {
      const nome = nomeDe("municipios", codigo);
      return nome === undefined ? { codigo } : { codigo, nome };
    })
    .sort(
      (primeiro, segundo) =>
        emPortugues.compare(primeiro.nome ?? "", segundo.nome ?? "") || primeiro.codigo - segundo.codigo,
    );
}

export function classificacoes(tabelas: TabelasDoMotor, data: string): Classificacao[] {
  exigirData(data);
  return tabelas
    .linhas("classificacoes")
    .filter((linha) => vigente(linha, data))
    .map((linha) => ({
      codigo: linha.codigo,
      cst: cstDe(tabelas, linha),
      ...descricaoDe("classificacoes", linha.id),
      tipoAliquota: linha.tipoAliquota,
      nomenclatura: linha.nomenclatura,
      inicio: linha.inicio,
      fim: linha.fim,
    }))
    .sort((primeiro, segundo) => ordinal(primeiro.codigo, segundo.codigo));
}

export function situacoes(tabelas: TabelasDoMotor, data: string): Situacao[] {
  exigirData(data);
  return tabelas
    .linhas("situacoesTributarias")
    .filter((linha) => vigente(linha, data))
    .map((linha) => ({
      cst: linha.cst,
      ...descricaoDe("situacoes", linha.id),
      gIBSCBS: linha.gIBSCBS,
      gIBSCBSMono: linha.gIBSCBSMono,
      gRed: linha.gRed,
      gDif: linha.gDif,
      gTransfCred: linha.gTransfCred,
      gCredPresIBSZFM: linha.gCredPresIBSZFM,
      gAjusteCompet: linha.gAjusteCompet,
      inicio: linha.inicio,
      fim: linha.fim,
    }))
    .sort((primeiro, segundo) => ordinal(primeiro.cst, segundo.cst));
}
