import { ufPorSigla } from "../calculo/consultas-base.js";
import { NOMES } from "../gerado/nomes.js";
import { vigente, type Base } from "../nucleo/tabelas.js";
import { exigirData } from "./datas.js";

export interface Municipio {
  codigo: number;
  nome: string;
}

export interface Classificacao {
  codigo: string;
  cst: string;
  descricao: string;
  tipoAliquota: string;
  nomenclatura: string | null;
  inicio: string;
  fim: string | null;
}

export interface Situacao {
  cst: string;
  descricao: string;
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

function nomeDe(grupo: keyof Nomes, chave: number): string {
  let mapa = mapas.get(grupo);
  if (!mapa) mapas.set(grupo, (mapa = new Map((nomes ??= JSON.parse(NOMES) as Nomes)[grupo])));
  return mapa.get(chave) ?? "";
}

const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function municipios(b: Base, uf: string): Municipio[] {
  const codigoUf = ufPorSigla(b, uf);
  if (codigoUf === undefined) throw b.erro("UfNaoEncontrada", uf);
  const ordem = new Intl.Collator("pt-BR");
  return b
    .por("municipios", "uf", codigoUf)
    .map((m) => ({ codigo: m["codigo"] as number, nome: nomeDe("municipios", m["codigo"]) }))
    .sort((x, y) => ordem.compare(x.nome, y.nome) || x.codigo - y.codigo);
}

export function classificacoes(b: Base, data: string): Classificacao[] {
  exigirData(data);
  return b
    .linhas("classificacoes")
    .filter((c) => vigente(c, data))
    .map((c) => ({
      codigo: c["codigo"] as string,
      cst: b.um("situacoesTributarias", "id", c["situacao"])!["cst"] as string,
      descricao: nomeDe("classificacoes", c["id"]),
      tipoAliquota: c["tipoAliquota"] as string,
      nomenclatura: c["nomenclatura"] as string | null,
      inicio: c["inicio"] as string,
      fim: c["fim"] as string | null,
    }))
    .sort((x, y) => ordinal(x.codigo, y.codigo));
}

export function situacoes(b: Base, data: string): Situacao[] {
  exigirData(data);
  return b
    .linhas("situacoesTributarias")
    .filter((s) => vigente(s, data))
    .map((s) => ({
      cst: s["cst"] as string,
      descricao: nomeDe("situacoes", s["id"]),
      gIBSCBS: s["gIBSCBS"] as boolean,
      gIBSCBSMono: s["gIBSCBSMono"] as boolean,
      gRed: s["gRed"] as boolean,
      gDif: s["gDif"] as boolean,
      gTransfCred: s["gTransfCred"] as boolean,
      gCredPresIBSZFM: s["gCredPresIBSZFM"] as boolean,
      gAjusteCompet: s["gAjusteCompet"] as boolean,
      inicio: s["inicio"] as string,
      fim: s["fim"] as string | null,
    }))
    .sort((x, y) => ordinal(x.cst, y.cst));
}
