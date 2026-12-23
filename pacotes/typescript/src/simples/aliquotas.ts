import { Decimal } from "../nucleo/decimal.js";
import type { ErroDeItem } from "../tipos.js";
import type { Catalogo } from "./catalogo.js";
import { ANEXOS, ANEXOS_COM_ISS, type AnexoLido, type Efetivas, type ParLido } from "./entrada.js";
import type { LinhaAtividade } from "./linhas.js";
import { aparado, informado } from "./texto.js";
import type { MotivoResolucao, RegraAliquota, TipoAliquota } from "./tipos.js";

export interface FormatoDeNumero {
  inteiros: number;
  casas: number;
  descricao: string;
}

export const FORMATO_DE_VALOR: FormatoDeNumero = {
  inteiros: 13,
  casas: 2,
  descricao: "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)",
};

export const FORMATO_DE_ALIQUOTA: FormatoDeNumero = {
  inteiros: 3,
  casas: 34,
  descricao: "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)",
};

export interface CampoNumerico {
  campo: string;
  ausente: string;
  invalido: string;
}

export const ALIQUOTA_CBS: CampoNumerico = { campo: "pCBSSN", ausente: "VSN-004", invalido: "VSN-005" };
export const ALIQUOTA_IBS: CampoNumerico = { campo: "pIBSSN", ausente: "VSN-006", invalido: "VSN-007" };

export interface ParDeAliquota {
  pCbs: Decimal | undefined;
  pIbs: Decimal | undefined;
}

interface AliquotasDoAnexo {
  par: ParDeAliquota;
  semRedistribuicao: ParDeAliquota | undefined;
}

export interface AliquotasDoContribuinte {
  fatorR: boolean | undefined;
  impedimento: boolean;
  anexos: Map<string, AliquotasDoAnexo>;
}

export type FatosDaOperacao = Map<string, number>;

export interface ParEscolhido {
  anexo?: string;
  tipo?: TipoAliquota;
  regra?: RegraAliquota;
  par?: ParDeAliquota | undefined;
  semAusente?: boolean;
  caminho?: string;
  motivo: MotivoResolucao;
}

export interface PedidoDePar {
  data: string;
  atividade: LinhaAtividade;
  admissivel: boolean;
  doContribuinte: AliquotasDoContribuinte;
  fatos: FatosDaOperacao;
}

interface Leitura {
  catalogo: Catalogo;
  erros: ErroDeItem[];
}

interface RegraDoIss {
  regra: RegraAliquota;
  tipo: TipoAliquota;
}

export function converter(valor: string, { inteiros, casas, descricao }: FormatoDeNumero): Decimal | string {
  const padrao = new RegExp(`^\\d{1,${inteiros}}(\\.\\d{1,${casas}})?$`);
  const texto = aparado(valor);
  if (padrao.test(texto)) return Decimal.de(texto);
  return texto.startsWith("-") && padrao.test(texto.slice(1))
    ? `O valor não pode ser negativo, recebido: '${valor}'.`
    : `O valor não é um número decimal válido, recebido: '${valor}'. Informe ${descricao}.`;
}

function lerAliquota(
  { catalogo, erros }: Leitura,
  texto: string | undefined,
  caminho: string,
  { campo, invalido }: CampoNumerico,
): Decimal | undefined {
  const valor = informado(texto);
  if (valor === undefined) return undefined;
  const lido = converter(valor, FORMATO_DE_ALIQUOTA);
  if (typeof lido !== "string") return lido;
  erros.push(catalogo.global(invalido, `${caminho}/${campo}`, lido));
  return undefined;
}

const lerPar = (leitura: Leitura, par: ParLido, caminho: string): ParDeAliquota => ({
  pCbs: lerAliquota(leitura, par.pCbs, caminho, ALIQUOTA_CBS),
  pIbs: lerAliquota(leitura, par.pIbs, caminho, ALIQUOTA_IBS),
});

function lerAnexo(leitura: Leitura, anexo: AnexoLido, caminho: string): AliquotasDoAnexo {
  const par = lerPar(leitura, anexo.par, caminho);
  const sem = anexo.semRedistribuicao;
  const temSem = sem && (informado(sem.pCbs) !== undefined || informado(sem.pIbs) !== undefined);
  const semRedistribuicao = temSem ? lerPar(leitura, sem, `${caminho}/semRedistribuicaoISS`) : undefined;
  return { par, semRedistribuicao };
}

export function lerAliquotasDoContribuinte(
  catalogo: Catalogo,
  efetivas: Efetivas,
): AliquotasDoContribuinte | ErroDeItem[] {
  const leitura: Leitura = { catalogo, erros: [] };
  const anexos = new Map<string, AliquotasDoAnexo>();
  for (const sigla of ANEXOS) {
    const anexo = efetivas.anexos[sigla];
    if (anexo) anexos.set(sigla, lerAnexo(leitura, anexo, `aliquotasEfetivas/anexo${sigla}`));
  }
  if (leitura.erros.length) return leitura.erros;
  return { fatorR: efetivas.fatorR, impedimento: efetivas.impedimento, anexos };
}

function situacaoDoIss(catalogo: Catalogo, { data, fatos }: PedidoDePar, regra: RegraAliquota): RegraDoIss | undefined {
  const [eleita] = catalogo
    .vigentes("situacoesIssParAliquota", data)
    .filter((situacao) => situacao.regra === regra && String(fatos.get(situacao.campo)) === situacao.valor)
    .sort((primeira, segunda) => primeira.ordem - segunda.ordem || primeira.id - segunda.id);
  return eleita && { regra: eleita.regra, tipo: eleita.tipoAliquota };
}

const semRedistribuicaoPor = (regra: RegraAliquota): RegraDoIss => ({ regra, tipo: "SEM_REDISTRIBUICAO" });

function regraDoIss(catalogo: Catalogo, pedido: PedidoDePar): RegraDoIss {
  if (pedido.doContribuinte.impedimento) return semRedistribuicaoPor("ISS_FORA_DO_SIMPLES");
  const fora = situacaoDoIss(catalogo, pedido, "ISS_FORA_DO_SIMPLES");
  if (fora) return fora;
  if (pedido.atividade.inIssNoSimples !== true) return semRedistribuicaoPor("ATIVIDADE_SEM_ISS");
  for (const regra of ["ISS_NAO_INCIDE", "ISENCAO_MUNICIPAL", "ISS_RETIDO"] as const) {
    const situacao = situacaoDoIss(catalogo, pedido, regra);
    if (situacao) return situacao;
  }
  return { regra: "PADRAO", tipo: "COM_REDISTRIBUICAO" };
}

function parDoAnexo(catalogo: Catalogo, pedido: PedidoDePar, anexo: string): ParEscolhido {
  const doAnexo = pedido.doContribuinte.anexos.get(anexo);
  const caminhoDoAnexo = `anexo${anexo}`;
  const escolhido = (
    { tipo, regra }: RegraDoIss,
    par: ParDeAliquota | undefined,
    caminho = caminhoDoAnexo,
    semAusente = false,
  ): ParEscolhido => {
    const motivo = par?.pCbs ? "RESOLVIDA" : "ANEXO_SEM_ALIQUOTA";
    return { anexo, tipo, regra, par, semAusente, caminho, motivo };
  };
  if (!ANEXOS_COM_ISS.has(anexo)) return escolhido({ tipo: "PAR_UNICO", regra: "ANEXO_SEM_ISS" }, doAnexo?.par);
  const eleita = regraDoIss(catalogo, pedido);
  if (eleita.tipo !== "SEM_REDISTRIBUICAO") return escolhido(eleita, doAnexo?.par);
  const sem = doAnexo?.semRedistribuicao;
  if (sem) return escolhido(eleita, sem, `${caminhoDoAnexo}/semRedistribuicaoISS`);
  return escolhido(eleita, doAnexo?.par, caminhoDoAnexo, true);
}

export function escolherPar(catalogo: Catalogo, pedido: PedidoDePar): ParEscolhido {
  const { atividade, admissivel, doContribuinte } = pedido;
  if (!admissivel) return { regra: "DOCUMENTO", motivo: "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO" };
  const comFator = atividade.anexoComFatorR ?? "";
  const semFator = atividade.anexoSemFatorR ?? "";
  if (!comFator && !semFator) {
    const par = { pCbs: Decimal.ZERO, pIbs: Decimal.ZERO };
    return { tipo: "SEM_ALIQUOTA", regra: "ATIVIDADE_NAO_TRIBUTADA", par, motivo: "ATIVIDADE_SEM_ANEXO" };
  }
  if (comFator && doContribuinte.fatorR === undefined) return { motivo: "FATOR_R_AUSENTE" };
  const anexo = comFator && doContribuinte.fatorR ? comFator : semFator;
  return parDoAnexo(catalogo, pedido, anexo);
}
