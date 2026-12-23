import { paraInteiro } from "../nucleo/entrada.js";
import { ErroDeLeitura, LIMITE_DE_LISTA, Numero, quantidadeNaChave, repetidos, type Json } from "../nucleo/json.js";

export const ANEXOS = ["I", "II", "III", "IV", "V"] as const;

export interface Item {
  nulo?: boolean;
  numero?: number | undefined;
  atividade?: string | undefined;
  classificacao?: string | undefined;
  baseCalculo?: string | undefined;
  seletivo?: string | undefined;
  ncm?: string | undefined;
  nbs?: string | undefined;
  pIbs?: string | undefined;
  pCbs?: string | undefined;
  tribIssqn?: string | undefined;
  tpRetIssqn?: string | undefined;
  tpBm?: string | undefined;
}

export interface Par {
  pCbs: string | undefined;
  pIbs: string | undefined;
}

export interface AnexoLido {
  par: Par;
  semRedistribuicao: Par | undefined;
}

export interface Efetivas {
  fatorR: boolean | undefined;
  impedimento: boolean;
  anexos: (AnexoLido | undefined)[];
}

export interface Operacao {
  id: string | undefined;
  versao: string | undefined;
  data: string | undefined;
  tpDoc: string | undefined;
  crt: string | undefined;
  tpRegime: string | undefined;
  opSimpNac: string | undefined;
  regApIbsCbs: string | undefined;
  regApTrib: string | undefined;
  tpEnteGov: string | undefined;
  efetivas: Efetivas | undefined;
  itens: Item[] | undefined;
}

type Objeto = { [campo: string]: Json };

const ehObjeto = (v: Json): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Numero);

const invalido = (tipo: string, nome: string): ErroDeLeitura => new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` (${nome})`);

const campo = (o: Objeto, nome: string): Json | undefined => (Object.hasOwn(o, nome) ? (o[nome] ?? undefined) : undefined);

function texto(o: Objeto, nome: string): string | undefined {
  const v = campo(o, nome);
  if (v === undefined) return undefined;
  if (typeof v === "string") return v;
  if (v instanceof Numero) return v.texto;
  if (typeof v === "boolean") return String(v);
  throw invalido("java.lang.String", nome);
}

function objeto(o: Objeto, nome: string): Objeto | undefined {
  const v = campo(o, nome);
  if (v === undefined) return undefined;
  if (ehObjeto(v)) return v;
  throw invalido("java.lang.Object", nome);
}

function logico(o: Objeto, nome: string): boolean | undefined {
  const v = campo(o, nome);
  if (v === undefined || typeof v === "boolean") return v;
  if (v instanceof Numero && !/[.eE]/.test(v.texto)) return /[1-9]/.test(v.texto);
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "" || t === "null") return undefined;
    if (t === "true" || t === "True" || t === "TRUE") return true;
    if (t === "false" || t === "False" || t === "FALSE") return false;
  }
  throw invalido("java.lang.Boolean", nome);
}

function conferirRepetidos(o: Objeto, ler: (um: Objeto) => unknown): void {
  for (const [nome, anterior] of repetidos.get(o) ?? []) ler({ [nome]: anterior });
}

function apelido(o: Objeto, nomes: string[]): string | undefined {
  const nome = Object.keys(o).reverse().find((c) => nomes.includes(c));
  return nome === undefined ? undefined : texto(o, nome);
}

function numeroDoItem(o: Objeto): number | undefined {
  const v = campo(o, "numero");
  if (v === undefined || (typeof v === "string" && ["", "null"].includes(v.trim()))) return undefined;
  return paraInteiro(v, "java.lang.Integer", 31);
}

function item(o: Objeto): Item {
  conferirRepetidos(o, item);
  return {
    numero: numeroDoItem(o),
    atividade: texto(o, "cAtivSN"),
    classificacao: texto(o, "cClassTrib"),
    baseCalculo: texto(o, "baseCalculo"),
    seletivo: texto(o, "valorImpostoSeletivo"),
    ncm: apelido(o, ["ncm", "NCM"]),
    nbs: apelido(o, ["nbs", "NBS"]),
    pIbs: texto(o, "pIBSSN"),
    pCbs: texto(o, "pCBSSN"),
    tribIssqn: texto(o, "tribISSQN"),
    tpRetIssqn: texto(o, "tpRetISSQN"),
    tpBm: texto(o, "tpBM"),
  };
}

const par = (o: Objeto): Par => ({ pCbs: texto(o, "pCBSSN"), pIbs: texto(o, "pIBSSN") });

function efetivas(o: Objeto): Efetivas {
  return {
    fatorR: logico(o, "fatorR"),
    impedimento: logico(o, "impedimentoSublimite") === true,
    anexos: ANEXOS.map((sigla) => {
      const a = objeto(o, `anexo${sigla}`);
      if (!a) return undefined;
      const sem = sigla === "I" || sigla === "II" ? undefined : objeto(a, "semRedistribuicaoISS");
      const semRedistribuicao = sem && par(sem);
      return { par: par(a), semRedistribuicao };
    }),
  };
}

function raiz(json: Json, tipo: string): Objeto {
  if (ehObjeto(json)) return json;
  if (Array.isArray(json)) throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` from Array value (token \`JsonToken.START_ARRAY\`)`);
  if (typeof json === "string") {
    throw new ErroDeLeitura(`Cannot construct instance of \`${tipo}\` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('${json}')`);
  }
  throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\``);
}

function itens(o: Objeto): Item[] | undefined {
  const lista = campo(o, "itens");
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) throw invalido("java.util.ArrayList", "itens");
  return lista.map((i) => {
    if (i === null) return { nulo: true };
    if (ehObjeto(i)) return item(i);
    throw invalido("java.lang.Object", "itens");
  });
}

export function lerOperacao(json: Json, tipo: string, assistido: boolean): Operacao {
  const o = raiz(json, tipo);
  if (quantidadeNaChave(o, "itens") > LIMITE_DE_LISTA) throw new ErroDeLeitura("Quantidade de itens acima do limite");
  conferirRepetidos(o, (um) => lerOperacao(um, tipo, assistido));
  const lidos = itens(o);
  const linha = assistido ? undefined : objeto(o, "aliquotasEfetivas");
  const lidas = linha && efetivas(linha);
  return {
    id: texto(o, "id"),
    versao: texto(o, "versao"),
    data: texto(o, "data"),
    tpDoc: texto(o, "tpDoc"),
    crt: texto(o, "CRT"),
    tpRegime: texto(o, "tpRegimeIBSCBS"),
    opSimpNac: texto(o, "opSimpNac"),
    regApIbsCbs: texto(o, "regApIBSCBSSN"),
    regApTrib: texto(o, "regApTribSN"),
    tpEnteGov: texto(o, "tpEnteGov"),
    efetivas: lidas,
    itens: lidos,
  };
}
