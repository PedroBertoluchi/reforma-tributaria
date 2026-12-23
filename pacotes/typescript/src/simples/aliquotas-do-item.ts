import type { Decimal } from "../nucleo/decimal.js";
import { ALIQUOTA_CBS, ALIQUOTA_IBS, escolherPar } from "./aliquotas.js";
import type { AliquotasDoContribuinte, CampoNumerico, FatosDaOperacao, ParEscolhido } from "./aliquotas.js";
import type { AtividadeDoItem } from "./atividade-do-item.js";
import type { Item } from "./entrada.js";
import type { ErrosDoItem } from "./erros-do-item.js";
import { avaliarIss, type AvaliacaoDoIss } from "./iss.js";
import { VOCABULARIO, type LinhaAtividade } from "./linhas.js";
import type { ResolucaoItem } from "./tipos.js";

export interface AliquotasDoItem {
  pIbs?: Decimal | undefined;
  pCbs?: Decimal | undefined;
  resolucao?: ResolucaoItem | undefined;
}

export interface PedidoDeAliquotasInformadas {
  item: Item;
  exigeCbs: boolean;
  exigeIbs: boolean;
  errosDoItem: ErrosDoItem;
}

export interface PedidoDeAliquotasDaLinha extends PedidoDeAliquotasInformadas {
  atividade: AtividadeDoItem;
  doContribuinte: AliquotasDoContribuinte;
  fatos: FatosDaOperacao;
}

const RESOLUCAO_VAZIA = {
  numero: null,
  cAtivSN: null,
  anexoAplicado: null,
  tipoAliquota: null,
  regraAliquota: null,
  pIBSSN: null,
  pCBSSN: null,
};

export const resolucaoDe = (
  numero: number | undefined,
  { motivo, avisos = [], ...escolhas }: Partial<ResolucaoItem> & Pick<ResolucaoItem, "motivo">,
): ResolucaoItem => ({ ...RESOLUCAO_VAZIA, ...escolhas, motivo, avisos, numero: numero ?? null });

export function aliquotasInformadas(pedido: PedidoDeAliquotasInformadas): AliquotasDoItem {
  const { item, exigeCbs, exigeIbs, errosDoItem } = pedido;
  const pCbs = errosDoItem.lerAliquota(item.pCbs, exigeCbs, ALIQUOTA_CBS);
  const pIbs = errosDoItem.lerAliquota(item.pIbs, exigeIbs, ALIQUOTA_IBS);
  return { pCbs, pIbs };
}

function exigirDaLinha(escolha: ParEscolhido, { campo, ausente }: CampoNumerico, errosDoItem: ErrosDoItem): void {
  const anexo = escolha.anexo ?? "null";
  const par = escolha.tipo === "SEM_REDISTRIBUICAO" && !escolha.semAusente ? "sem" : "com";
  const qualificacao =
    escolha.tipo === "PAR_UNICO" ? "" : ` (par ${par} redistribuição do ISS, regra ${escolha.regra ?? "null"})`;
  const detalhe =
    `A alíquota ${campo} do anexo ${anexo}${qualificacao} é exigida para o cálculo do item ` +
    "e não está na linha de alíquotas.";
  errosDoItem.incluirNoPonteiro(ausente, `#/aliquotasEfetivas/${escolha.caminho ?? "null"}/${campo}`, detalhe);
}

function avaliarIssDoItem(
  pedido: PedidoDeAliquotasDaLinha,
  linha: LinhaAtividade,
): Pick<AvaliacaoDoIss, "fatos" | "avisos"> {
  const { item, atividade, fatos, errosDoItem } = pedido;
  if (!atividade.admissivel) return { fatos, avisos: [] };
  const nfse = errosDoItem.contexto.vocabulario === VOCABULARIO.NFSE;
  const iss = avaliarIss(nfse, linha, item, fatos);
  for (const recusa of iss.recusas) errosDoItem.incluirNoCampo(recusa.codigo, recusa.campo, recusa.detalhe);
  return iss;
}

function conferirEscolha(escolha: ParEscolhido, pedido: PedidoDeAliquotasDaLinha): void {
  const { atividade, exigeCbs, exigeIbs, errosDoItem } = pedido;
  if (escolha.motivo === "FATOR_R_AUSENTE") {
    const detalhe = `O fatorR é exigido: a atividade ${atividade.codigo ?? "null"} é sujeita ao fator "r"`;
    errosDoItem.incluirNoPonteiro("VSN-040", "#/aliquotasEfetivas/fatorR", `${detalhe} (Anexo III ou V).`);
  }
  if (escolha.caminho === undefined) return;
  if (exigeCbs && !escolha.par?.pCbs) exigirDaLinha(escolha, ALIQUOTA_CBS, errosDoItem);
  if (exigeIbs && !escolha.par?.pIbs) exigirDaLinha(escolha, ALIQUOTA_IBS, errosDoItem);
}

export function aliquotasDaLinha(pedido: PedidoDeAliquotasDaLinha): AliquotasDoItem {
  const { item, atividade, doContribuinte, errosDoItem } = pedido;
  const cAtivSN = atividade.codigo ?? null;
  const { linha, admissivel } = atividade;
  if (!linha) return { resolucao: resolucaoDe(item.numero, { cAtivSN, motivo: "ATIVIDADE_DESCONHECIDA" }) };
  const { catalogo, data } = errosDoItem.contexto;
  const { fatos, avisos } = avaliarIssDoItem(pedido, linha);
  const escolha = escolherPar(catalogo, { data, atividade: linha, admissivel, doContribuinte, fatos });
  conferirEscolha(escolha, pedido);
  if (escolha.semAusente) {
    avisos.push(
      `Par sem redistribuição do ISS ausente no anexo ${escolha.anexo ?? "null"}; ` +
        "aplicado o par com redistribuição, igual quando o ISS não passa do teto.",
    );
  }
  const pCbs = escolha.par?.pCbs;
  const pIbs = escolha.par?.pIbs;
  const resolucao = resolucaoDe(item.numero, {
    cAtivSN,
    anexoAplicado: escolha.anexo ?? null,
    tipoAliquota: escolha.tipo ?? null,
    regraAliquota: escolha.regra ?? null,
    pIBSSN: pIbs?.textoPlano() ?? null,
    pCBSSN: pCbs?.textoPlano() ?? null,
    motivo: escolha.motivo,
    avisos,
  });
  return { pIbs, pCbs, resolucao };
}
