import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";
import { coluna } from "./catalogo.js";

export interface Falha {
  codigo: string;
  campo: string | undefined;
  mensagem: string;
}

interface Tipo {
  campo: "ncm" | "nbs";
  nome: string;
  tabela: string;
  excecoes: string;
  tamanho: number;
  incompleto: string;
  naoAplicavel: string;
  naoEncontrado: string;
}

const NCM: Tipo = { campo: "ncm", nome: "NCM", tabela: "ncmAplicavel", excecoes: "excecoesNcmAplicavel", tamanho: 8, incompleto: "VSN-042", naoAplicavel: "VSN-047", naoEncontrado: "VSN-049" };
const NBS: Tipo = { campo: "nbs", nome: "NBS", tabela: "nbsAplicavel", excecoes: "excecoesNbsAplicavel", tamanho: 9, incompleto: "VSN-043", naoAplicavel: "VSN-048", naoEncontrado: "VSN-050" };

const SIGLAS = ["NFe ABI", "NFe", "NFCe", "CTe", "CTe OS", "CT-e Simplificado", "BPe", "BPe TA", "BPe TM", "NF3e", "NFSe", "NFSe Via", "NFCom", "DERE", "DIR", "Duimp", "NFAg", "NFGas"];

const falha = (codigo: string, campo: string | undefined, mensagem: string): Falha => ({ codigo, campo, mensagem });

const preenchido = (v: string | undefined): string | undefined => v || undefined;

export function estrutura(base: Base, ncmInformado: string | undefined, nbsInformado: string | undefined, data: string): Falha | undefined {
  const pares = [[preenchido(ncmInformado), NCM], [preenchido(nbsInformado), NBS]] as const;
  if (pares[0][0] && pares[1][0]) return falha("VSN-041", "ncm", "Não é permitido informar NCM e NBS simultaneamente para um item");
  for (const [v, t] of pares) {
    if (v && (v.length !== t.tamanho || !/^\d+$/.test(v))) return falha("VSN-051", t.campo, `O ${t.nome} deve conter exclusivamente ${t.tamanho} dígitos ASCII, sem espaços ou símbolos.`);
  }
  for (const [v, t] of pares) {
    if (v && !base.um(t.campo, "codigo", v, data)) return falha(t.naoEncontrado, t.campo, `${t.nome} de código ${v} não encontrada para a data ${data}`);
  }
  return undefined;
}

const anexos = (base: Base, t: Tipo, classificacao: Linha): Linha[] => base.por(t.tabela, "classificacao", classificacao["id"]);

const temAnexo = (base: Base, t: Tipo, c: Linha, data: string): boolean => anexos(base, t, c).some((a) => vigente(a, data));

const incompleto = (t: Tipo): Falha => falha(t.incompleto, t.campo, `${t.nome} completo não informado`);

function criticar(base: Base, t: Tipo, codigo: string, c: Linha, data: string): Falha | undefined {
  if (!temAnexo(base, t, c, data)) return undefined;
  const casados = anexos(base, t, c).filter((a) => codigo.startsWith(coluna(a, t.campo)));
  const excecoesDe = (a: Linha): Linha[] => base.por(t.excecoes, "vinculo", a["id"]);
  const aplicavel = casados.some((a) => vigente(a, data));
  const excetuado = casados.some((a) => excecoesDe(a).some((e) => codigo.startsWith(coluna(e, t.campo)) && vigente(e, data)));
  const livre = casados
    .filter((a) => vigente(a, data))
    .some((a) => {
      const proprias = excecoesDe(a);
      return proprias.length === 0 || proprias.some((e) => !vigente(e, data));
    });
  if (aplicavel && (!excetuado || livre)) return undefined;
  return falha(t.naoAplicavel, t.campo, `${t.nome} de código ${codigo} não vinculada à Classificação Tributária de código ${coluna(c, "codigo")} (CBS e IBS)`);
}

const exigir = (base: Base, t: Tipo, codigo: string, c: Linha, data: string): Falha | undefined =>
  codigo.length !== t.tamanho ? incompleto(t) : criticar(base, t, codigo, c, data);

function aplicavel(base: Base, t: Tipo, codigo: string, c: Linha, data: string): Falha | undefined {
  const inteiro = codigo.length === t.tamanho;
  if (temAnexo(base, t, c, data) && !inteiro) return incompleto(t);
  return inteiro ? criticar(base, t, codigo, c, data) : undefined;
}

const normalizar = (sigla: string): string => sigla.replace(/[\p{White_Space}_-]/gu, "").toUpperCase();

export function porClassificacao(base: Base, sigla: string, c: Linha, ncmInformado: string | undefined, nbsInformado: string | undefined, data: string): Falha | undefined {
  const ncm = preenchido(ncmInformado);
  const nbs = preenchido(nbsInformado);
  const dfe = normalizar(sigla);
  const oficial = SIGLAS.find((s) => normalizar(s) === dfe) ?? sigla;
  const compativel = base
    .por("tiposDfeClassificacoes", "classificacao", c["id"])
    .some((v) => vigente(v, data) && base.linhas("tiposDfe").some((t) => t["id"] === v["tipoDfe"] && normalizar(coluna(t, "sigla")) === dfe));
  const nfe = dfe === "NFE" || dfe === "NFCE";
  const nfse = dfe === "NFSE";
  const temNcm = temAnexo(base, NCM, c, data);
  const temNbs = temAnexo(base, NBS, c, data);
  const [exigeNcm, exigeNbs] = !compativel ? [false, false] : coluna(c, "codigo") === "200038" ? [nfe, nfse] : nfse ? [temNcm, temNbs] : [nfe && temNcm, false];
  const campo = ncm ? "ncm" : nbs ? "nbs" : undefined;
  const incompativel = (nome: string): Falha =>
    falha("VSN-045", campo, `${nome} não permitida para a Classificação Tributária de código ${coluna(c, "codigo")} no tipo de documento ${oficial}`);
  if (exigeNcm && exigeNbs) {
    if (ncm) return exigir(base, NCM, ncm, c, data);
    if (nbs) return exigir(base, NBS, nbs, c, data);
    return falha("VSN-044", undefined, `A Classificação Tributária de código ${coluna(c, "codigo")} exige NCM ou NBS completo para o tipo de documento ${oficial}`);
  }
  if (exigeNcm) return nbs ? incompativel("NBS") : exigir(base, NCM, ncm ?? "", c, data);
  if (exigeNbs) return ncm ? incompativel("NCM") : exigir(base, NBS, nbs ?? "", c, data);
  if (!ncm && !nbs) return undefined;
  if (ncm && nfse) return incompativel("NCM");
  if (nbs && nfe) return incompativel("NBS");
  if (nfe || nfse) return undefined;
  return ncm ? aplicavel(base, NCM, ncm, c, data) : aplicavel(base, NBS, nbs!, c, data);
}
