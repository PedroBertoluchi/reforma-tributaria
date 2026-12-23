import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";
import { lerLinhas, type Fatos, type Linhas } from "./aliquotas.js";
import { coluna, recente, type Catalogo } from "./catalogo.js";
import type { Compra } from "./conta.js";
import type { Operacao } from "./entrada.js";
import { descreverRegime, Erros, type Regime } from "./erros.js";
import { aparado, cru, numero } from "./texto.js";
import type { ErroSimples } from "./tipos.js";

export interface Contexto {
  nucleo: Base;
  catalogo: Catalogo;
  data: string;
  tpDoc: number;
  regime: Linha;
  compra: Compra | undefined;
  vocabulario: string | undefined;
  admiteSeletivo: boolean;
  casas: number | undefined;
  sigla: string;
  ncmZero: boolean;
}

export type Fonte = { tipo: "informadas" } | { tipo: "linha"; linhas: Linhas; fatos: Fatos } | { tipo: "nenhuma" };

export interface Preparo {
  contexto: Contexto;
  fonte: Fonte;
  avisos: string[];
}

function regimeDeApuracao(catalogo: Catalogo, vocabulario: string, i: Regime, data: string): Linha | undefined {
  const esperado = Object.entries({ crt: i.crt, tpregimeibscbs: i.tpRegime, opsimpnac: i.opSimpNac, regapibscbssn: i.regApIbsCbs });
  const apuracao = (e: Linha): Linha | undefined => catalogo.vigentes("regimesApuracao", data).find((r) => r["id"] === e["rasnId"]);
  const enquadramento = recente(
    catalogo
      .vigentes("enquadramentosRegime", data)
      .filter((e) => coluna(e, "vocabularioRegime") === vocabulario && esperado.every(([c, v]) => coluna(e, c) === String(v ?? "")) && apuracao(e)),
  );
  return enquadramento && apuracao(enquadramento);
}

function siglaEZero(nucleo: Base, documento: Linha, data: string): { sigla: string; ncmZero: boolean } {
  const tipo = nucleo.linhas("tiposDfe").find((t) => t["id"] === documento["tpdfId"] && vigente(t, data));
  return tipo ? { sigla: coluna(tipo, "sigla"), ncmZero: tipo["permiteNcmZero"] === true } : { sigla: "", ncmZero: false };
}

export function prepararAssistido(nucleo: Base, catalogo: Catalogo, o: Operacao): Preparo | ErroSimples[] {
  const erros = new Erros(catalogo);
  erros.identificacao(o);
  const data = erros.data(o);
  const documento = erros.documento(nucleo, o, data);
  erros.regimeAssistido(o);
  erros.ente(o);
  erros.itens(o);
  const crt = numero(o.crt);
  if (data === undefined || !documento || crt === undefined || erros.lista.length) return erros.lista;
  const pedido: Regime = { crt, tpRegime: crt === 3 ? 2 : undefined, opSimpNac: undefined, regApIbsCbs: undefined };
  const regime = regimeDeApuracao(catalogo, "CRT", pedido, data);
  if (!regime) {
    erros.incluir("VSN-026", "CRT", `Não há parametrização de regime de apuração do Simples Nacional vigente para CRT=${cru(o.crt)} e tpRegimeIBSCBS=${cru(o.tpRegime)} na data '${data}'.`);
    return erros.lista;
  }
  const lida = erros.compra(o, data);
  if (!lida) return erros.lista;
  const contexto: Contexto = {
    nucleo,
    catalogo,
    data,
    tpDoc: documento.tpDoc,
    regime,
    compra: lida.compra,
    vocabulario: undefined,
    admiteSeletivo: true,
    casas: undefined,
    ...siglaEZero(nucleo, documento.linha, data),
  };
  return { contexto, fonte: { tipo: "informadas" }, avisos: [] };
}

export function prepararNaoAssistido(nucleo: Base, catalogo: Catalogo, o: Operacao): Preparo | ErroSimples[] {
  const erros = new Erros(catalogo);
  erros.identificacao(o);
  const data = erros.data(o);
  erros.ente(o);
  erros.itens(o);
  const documento = erros.documento(nucleo, o, data);
  if (documento) {
    const d = documento.linha;
    if (coluna(d, "vocabularioRegime") === "NFSE") {
      erros.proibido(o.crt, "CRT", "NFS-e");
      erros.proibido(o.tpRegime, "tpRegimeIBSCBS", "NFS-e");
      erros.regimeNfse(o);
    } else {
      erros.proibido(o.opSimpNac, "opSimpNac", "documento com CRT");
      erros.proibido(o.regApIbsCbs, "regApIBSCBSSN", "documento com CRT");
      erros.proibido(o.regApTrib, "regApTribSN", "documento com CRT");
      erros.regimeCrt(o);
    }
    const quantidade = o.itens?.length ?? 0;
    const maximo = Number(coluna(d, "maximoItens") || Infinity);
    if (quantidade > maximo) {
      const admite = maximo === 1 ? "exatamente 1 item" : `no máximo ${maximo} itens`;
      erros.incluir("VSN-034", "itens", `O documento ${aparado(cru(o.tpDoc))} admite ${admite}, recebidos ${quantidade}.`);
    }
  }
  if (data === undefined || !documento || erros.lista.length) return erros.lista;
  const d = documento.linha;
  const vocabulario = coluna(d, "vocabularioRegime");
  const informado: Regime = { crt: numero(o.crt), tpRegime: numero(o.tpRegime), opSimpNac: numero(o.opSimpNac), regApIbsCbs: numero(o.regApIbsCbs) };
  const regApTrib = numero(o.regApTrib);
  const regime = regimeDeApuracao(catalogo, vocabulario, informado, data);
  if (!regime) {
    erros.foraDoEscopo(vocabulario, informado, data);
    return erros.lista;
  }
  const lida = erros.compra(o, data);
  if (!lida) return erros.lista;
  const avisos: string[] = [];
  let fonte: Fonte = { tipo: "nenhuma" };
  if (regime["inCalculaTributos"] === true) {
    if (!o.efetivas) {
      erros.incluir("VSN-039", "aliquotasEfetivas", "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória no cálculo não assistido quando o regime calcula tributos.");
      return erros.lista;
    }
    const linhas = lerLinhas(catalogo, o.efetivas);
    if (Array.isArray(linhas)) return linhas;
    if ((regime["inGeraIbs"] === true) === linhas.impedimento) {
      avisos.push(`Regime de apuração ${coluna(regime, "cd")} (${descreverRegime(informado, vocabulario)}) diverge do indicador de impedimento por sublimite da linha de alíquotas (${linhas.impedimento})`);
    }
    const fatos: Fatos = new Map();
    if (informado.crt !== undefined) fatos.set("CRT", informado.crt);
    if (informado.regApIbsCbs !== undefined) fatos.set("regApIBSCBSSN", informado.regApIbsCbs);
    if (regApTrib !== undefined) fatos.set("regApTribSN", regApTrib);
    fonte = { tipo: "linha", linhas, fatos };
  }
  if (informado.regApIbsCbs === 2 && regApTrib === 1) {
    avisos.push("regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u2014 quem excede o sublimite tem o ISS fora do Simples Nacional");
  }
  const casas = coluna(d, "casasAliquotaCalculo");
  const contexto: Contexto = {
    nucleo,
    catalogo,
    data,
    tpDoc: documento.tpDoc,
    regime,
    compra: lida.compra,
    vocabulario,
    admiteSeletivo: d["inAdmiteIs"] === true,
    casas: casas === "" ? undefined : Number(casas),
    ...siglaEZero(nucleo, d, data),
  };
  return { contexto, fonte, avisos };
}
