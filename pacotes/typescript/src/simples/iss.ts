import type { Linha } from "../nucleo/tabelas.js";
import type { Fatos } from "./aliquotas.js";
import { coluna } from "./catalogo.js";
import type { Item } from "./entrada.js";
import { informado, inteiro } from "./texto.js";

export interface Recusa {
  codigo: string;
  campo: string;
  detalhe: string;
}

export interface Iss {
  recusas: Recusa[];
  avisos: string[];
}

export function avaliarIss(nfse: boolean, atividade: Linha, item: Item, fatos: Fatos): Iss {
  const [trib, retencao, beneficio] = [informado(item.tribIssqn), informado(item.tpRetIssqn), informado(item.tpBm)];
  const iss: Iss = { recusas: [], avisos: [] };
  if (!nfse) {
    const desconsiderados = [["tribISSQN", trib], ["tpRetISSQN", retencao], ["tpBM", beneficio]].filter(([, v]) => v !== undefined).map(([c]) => c);
    if (desconsiderados.length) iss.avisos.push(`${desconsiderados.join(", ")} desconsiderado(s): os campos do ISS só valem na NFS-e.`);
    return iss;
  }
  const recusar = (codigo: string, campo: string, detalhe: string): void => void iss.recusas.push({ codigo, campo, detalhe });
  const issNoSimples = atividade["inIssNoSimples"] === true;
  const cativ = coluna(atividade, "cativsn");
  const dominio = (v: string, maximo: number): number | undefined => {
    const n = inteiro(v);
    return n !== undefined && n >= 1 && n <= maximo ? n : undefined;
  };
  const tributacao = trib === undefined ? undefined : dominio(trib, 4);
  if (trib !== undefined && tributacao === undefined) {
    recusar("VSN-036", "tribISSQN", `A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '${trib}'.`);
  } else if (trib === undefined && issNoSimples) {
    recusar("VSN-036", "tribISSQN", `A tributação do ISSQN (tribISSQN) é obrigatória para a atividade ${cativ}, que tem ISS no Simples Nacional.`);
  }
  let tpRet: number | undefined;
  if (retencao !== undefined && tributacao !== undefined && tributacao !== 1) {
    iss.avisos.push(`tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN ${tributacao} (a NFS-e recusaria a combinação: regra E0580).`);
  } else if (retencao !== undefined) {
    tpRet = dominio(retencao, 3);
    if (tpRet === undefined) recusar("VSN-037", "tpRetISSQN", `O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '${retencao}'.`);
  } else if (issNoSimples && tributacao === 1) {
    recusar("VSN-037", "tpRetISSQN", `O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade ${cativ}, que tem ISS no Simples Nacional.`);
  }
  let tpBm: number | undefined;
  if (beneficio !== undefined && atividade["inAdmiteBeneficioMunicipal"] !== true) {
    iss.avisos.push(`tpBM desconsiderado: a atividade ${cativ} não admite benefício municipal do ISS (regra E0536 da NFS-e: só os subitens 7.02 e 7.05, atividades 12 e 13).`);
  } else if (beneficio !== undefined) {
    tpBm = dominio(beneficio, 4);
    if (tpBm === undefined) recusar("VSN-038", "tpBM", `O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '${beneficio}'.`);
  }
  if (tpBm === 1 && (tpRet === 2 || tpRet === 3)) {
    iss.avisos.push(`tpBM 1 (isenção) com tpRetISSQN ${tpRet}: combinação recusada pela NFS-e (regra E0594); vale a isenção municipal (par sem redistribuição).`);
  }
  if (tributacao !== undefined) fatos.set("tribISSQN", tributacao);
  if (tpRet !== undefined) fatos.set("tpRetISSQN", tpRet);
  if (tpBm !== undefined) fatos.set("tpBM", tpBm);
  return iss;
}
