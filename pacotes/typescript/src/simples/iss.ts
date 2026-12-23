import type { FatosDaOperacao } from "./aliquotas.js";
import type { Item } from "./entrada.js";
import type { LinhaAtividade } from "./linhas.js";
import { informado, inteiro } from "./texto.js";

export interface Recusa {
  codigo: string;
  campo: string;
  detalhe: string;
}

export interface AvaliacaoDoIss {
  recusas: Recusa[];
  avisos: string[];
  fatos: FatosDaOperacao;
}

interface CamposDoIss {
  tributacao: string | undefined;
  retencao: string | undefined;
  beneficio: string | undefined;
}

function inteiroAte(texto: string, maximo: number): number | undefined {
  const lido = inteiro(texto);
  return lido !== undefined && lido >= 1 && lido <= maximo ? lido : undefined;
}

function avisarDesconsiderados({ tributacao, retencao, beneficio }: CamposDoIss, avaliacao: AvaliacaoDoIss): void {
  const desconsiderados = [
    ["tribISSQN", tributacao],
    ["tpRetISSQN", retencao],
    ["tpBM", beneficio],
  ]
    .filter(([, valor]) => valor !== undefined)
    .map(([campo]) => campo);
  if (!desconsiderados.length) return;
  const campos = desconsiderados.join(", ");
  avaliacao.avisos.push(`${campos} desconsiderado(s): os campos do ISS só valem na NFS-e.`);
}

function lerTributacao(
  atividade: LinhaAtividade,
  texto: string | undefined,
  { recusas }: AvaliacaoDoIss,
): number | undefined {
  const recusar = (detalhe: string): void => void recusas.push({ codigo: "VSN-036", campo: "tribISSQN", detalhe });
  if (texto === undefined) {
    if (atividade.inIssNoSimples === true) {
      recusar(
        `A tributação do ISSQN (tribISSQN) é obrigatória para a atividade ${atividade.cativsn}, ` +
          "que tem ISS no Simples Nacional.",
      );
    }
    return undefined;
  }
  const tributacao = inteiroAte(texto, 4);
  if (tributacao === undefined) {
    recusar(`A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '${texto}'.`);
  }
  return tributacao;
}

function lerRetencao(
  atividade: LinhaAtividade,
  texto: string | undefined,
  tributacao: number | undefined,
  { recusas, avisos }: AvaliacaoDoIss,
): number | undefined {
  const recusar = (detalhe: string): void => void recusas.push({ codigo: "VSN-037", campo: "tpRetISSQN", detalhe });
  if (texto === undefined) {
    if (atividade.inIssNoSimples === true && tributacao === 1) {
      recusar(
        "O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade " +
          `${atividade.cativsn}, que tem ISS no Simples Nacional.`,
      );
    }
    return undefined;
  }
  if (tributacao !== undefined && tributacao !== 1) {
    avisos.push(
      `tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN ${tributacao} ` +
        "(a NFS-e recusaria a combinação: regra E0580).",
    );
    return undefined;
  }
  const retencao = inteiroAte(texto, 3);
  if (retencao === undefined) {
    recusar(`O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '${texto}'.`);
  }
  return retencao;
}

function lerBeneficio(
  atividade: LinhaAtividade,
  texto: string | undefined,
  { recusas, avisos }: AvaliacaoDoIss,
): number | undefined {
  if (texto === undefined) return undefined;
  if (atividade.inAdmiteBeneficioMunicipal !== true) {
    avisos.push(
      `tpBM desconsiderado: a atividade ${atividade.cativsn} não admite benefício municipal do ISS ` +
        "(regra E0536 da NFS-e: só os subitens 7.02 e 7.05, atividades 12 e 13).",
    );
    return undefined;
  }
  const beneficio = inteiroAte(texto, 4);
  if (beneficio === undefined) {
    const detalhe = `O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '${texto}'.`;
    recusas.push({ codigo: "VSN-038", campo: "tpBM", detalhe });
  }
  return beneficio;
}

export function avaliarIss(
  nfse: boolean,
  atividade: LinhaAtividade,
  item: Item,
  daOperacao: FatosDaOperacao,
): AvaliacaoDoIss {
  const campos: CamposDoIss = {
    tributacao: informado(item.tribIssqn),
    retencao: informado(item.tpRetIssqn),
    beneficio: informado(item.tpBm),
  };
  const avaliacao: AvaliacaoDoIss = { recusas: [], avisos: [], fatos: new Map(daOperacao) };
  if (!nfse) {
    avisarDesconsiderados(campos, avaliacao);
    return avaliacao;
  }
  const tributacao = lerTributacao(atividade, campos.tributacao, avaliacao);
  const retencao = lerRetencao(atividade, campos.retencao, tributacao, avaliacao);
  const beneficio = lerBeneficio(atividade, campos.beneficio, avaliacao);
  if (beneficio === 1 && (retencao === 2 || retencao === 3)) {
    avaliacao.avisos.push(
      `tpBM 1 (isenção) com tpRetISSQN ${retencao}: combinação recusada pela NFS-e (regra E0594); ` +
        "vale a isenção municipal (par sem redistribuição).",
    );
  }
  if (tributacao !== undefined) avaliacao.fatos.set("tribISSQN", tributacao);
  if (retencao !== undefined) avaliacao.fatos.set("tpRetISSQN", retencao);
  if (beneficio !== undefined) avaliacao.fatos.set("tpBM", beneficio);
  return avaliacao;
}
