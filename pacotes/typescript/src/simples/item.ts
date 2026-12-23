import type { Decimal } from "../nucleo/decimal.js";
import { vigente, type Linha } from "../nucleo/tabelas.js";
import { converter, DESCRICAO_ALIQUOTA, escolher, type Escolha, type Fatos, type Linhas } from "./aliquotas.js";
import { coluna, recente } from "./catalogo.js";
import { calcularTributos, semCalculo, type Insumo, type Tributos } from "./conta.js";
import type { Item } from "./entrada.js";
import { avaliarIss } from "./iss.js";
import { estrutura, porClassificacao, type Falha } from "./nomenclatura.js";
import type { Contexto, Fonte } from "./preparo.js";
import { aparado, informado, semAusentes } from "./texto.js";
import type { ErroSimples, EstadoItemSimples, MotivoNaoCalculo, ObjetoSimples, ResolucaoItem } from "./tipos.js";

const CBS = 2;
const DESCRICAO_VALOR = "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)";

class Coletor {
  estado: EstadoItemSimples = "CALCULADO";
  readonly erros: ErroSimples[] = [];

  constructor(readonly contexto: Contexto, private readonly indice: number) {}

  ponteiro(campo?: string): string {
    return campo === undefined ? `#/itens/${this.indice}` : `#/itens/${this.indice}/${campo}`;
  }

  noPonteiro(codigo: string, ponteiro: string, detalhe: string): void {
    if (this.estado === "CALCULADO") this.estado = "INCONSISTENCIA_ENTRADA";
    this.erros.push(this.contexto.catalogo.erro(codigo, ponteiro, detalhe));
  }

  erro(codigo: string, campo: string, detalhe: string): void {
    this.noPonteiro(codigo, this.ponteiro(campo), detalhe);
  }

  nomenclatura(falha: Falha | undefined): boolean {
    if (!falha) return true;
    this.noPonteiro(falha.codigo, this.ponteiro(falha.campo), falha.mensagem);
    return false;
  }

  private converter(valor: string, campo: string, codigo: string, inteiros: number, casas: number, descricao: string): Decimal | undefined {
    const lido = converter(valor, inteiros, casas, descricao);
    if (typeof lido !== "string") return lido;
    this.erro(codigo, campo, lido);
    return undefined;
  }

  valor(texto: string | undefined, campo: string, ausente: string, invalido: string): Decimal | undefined {
    const v = informado(texto);
    if (v !== undefined) return this.converter(v, campo, invalido, 13, 2, DESCRICAO_VALOR);
    this.erro(ausente, campo, "O campo é obrigatório e não foi informado.");
    return undefined;
  }

  seletivoNaoAdmitido(texto: string | undefined): void {
    const v = informado(texto);
    if (v === undefined) return;
    const lido = this.converter(v, "valorImpostoSeletivo", "VSN-003", 13, 2, DESCRICAO_VALOR);
    if (lido && lido.sinal() !== 0) this.erro("VSN-035", "valorImpostoSeletivo", `O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado, recebido: '${v}'.`);
  }

  aliquota(texto: string | undefined, exigida: boolean, campo: string, ausente: string, invalido: string): Decimal | undefined {
    const v = informado(texto);
    if (v !== undefined) return this.converter(v, campo, invalido, 3, 34, DESCRICAO_ALIQUOTA);
    if (exigida) this.erro(ausente, campo, "A alíquota é exigida para o cálculo do item e não foi informada.");
    return undefined;
  }
}

interface Atividade {
  codigo: string | undefined;
  linha: Linha | undefined;
  admissivel: boolean;
}

interface Aliquotas {
  pIbs?: Decimal | undefined;
  pCbs?: Decimal | undefined;
  resolucao?: ResolucaoItem | undefined;
}

export interface Processado {
  numero: number;
  objeto: ObjetoSimples;
  resolucao: ResolucaoItem | undefined;
  tributos?: Tributos;
}

const resolucaoDe = (numero: number | undefined, r: Partial<ResolucaoItem> & Pick<ResolucaoItem, "motivo">): ResolucaoItem => ({
  numero: numero ?? null,
  cAtivSN: r.cAtivSN ?? null,
  anexoAplicado: r.anexoAplicado ?? null,
  tipoAliquota: r.tipoAliquota ?? null,
  regraAliquota: r.regraAliquota ?? null,
  pIBSSN: r.pIBSSN ?? null,
  pCBSSN: r.pCBSSN ?? null,
  motivo: r.motivo,
  avisos: r.avisos ?? [],
});

function codigoDeAtividade(contexto: Contexto, texto: string | undefined): string | undefined {
  const v = informado(texto);
  if (v === undefined) return undefined;
  const codigo = aparado(v);
  return contexto.vocabulario !== undefined && /^\d$/.test(codigo) ? `0${codigo}` : codigo;
}

const tributaCbs = (contexto: Contexto, classificacao: Linha): boolean =>
  contexto.nucleo.por("tributosSituacoes", "tributo", CBS).some((v) => v["situacao"] === classificacao["situacao"]);

function naoImplementado(contexto: Contexto, codigo: string): boolean {
  const { nucleo, data } = contexto;
  return nucleo
    .por("classificacoes", "codigo", codigo)
    .filter((c) => vigente(c, data) && tributaCbs(contexto, c))
    .some((c) =>
      nucleo
        .por("tratamentosClassificacoes", "classificacao", c["id"])
        .filter((v) => vigente(v, data))
        .some((v) => nucleo.por("tratamentos", "id", v["tratamento"]).some((t) => t["possuiAjuste"] === true && vigente(t, data))),
    );
}

function tipoDeReceita(contexto: Contexto, codigo: string): Linha | undefined {
  const chave = (t: Linha): string => `${coluna(t, "vocabularioRegime") ? 1 : 0}${coluna(t, "inicio")}`;
  return contexto.catalogo
    .vigentes("tiposReceitaBruta", contexto.data)
    .filter((t) => coluna(t, "cd") === codigo && ["", contexto.vocabulario].includes(coluna(t, "vocabularioRegime")))
    .reduce<Linha | undefined>((melhor, t) => (melhor && chave(t) <= chave(melhor) ? melhor : t), undefined);
}

function classificar(contexto: Contexto, texto: string | undefined, coletor: Coletor): { classificacao: Linha; receita: Linha | undefined } | undefined {
  const campo = "cClassTrib";
  const v = informado(texto);
  if (v === undefined) {
    coletor.erro("VSN-020", campo, "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.");
    return undefined;
  }
  const codigo = aparado(v);
  const { nucleo, data, tpDoc } = contexto;
  const comCbs = nucleo.por("classificacoes", "codigo", codigo).filter((c) => tributaCbs(contexto, c));
  const classificacao = recente(comCbs.filter((c) => vigente(c, data)));
  if (!classificacao) {
    coletor.erro("VSN-021", campo, `O cClassTrib '${codigo}' não existe ou não está vigente na data '${data}': o tpRBSN não pôde ser determinado.`);
    return undefined;
  }
  const tipos = nucleo.por("tiposDfe", "tipo", tpDoc).filter((t) => vigente(t, data));
  const vinculado = comCbs.some((c) =>
    nucleo.por("tiposDfeClassificacoes", "classificacao", c["id"]).some((x) => vigente(x, data) && tipos.some((t) => t["id"] === x["tipoDfe"])),
  );
  if (!vinculado) {
    coletor.erro("VSN-022", campo, `O cClassTrib '${codigo}' não é admissível para o tipo de documento fiscal ${tpDoc}.`);
    return undefined;
  }
  const tpRbsn = coluna(classificacao, "tpRBSN");
  const receita = tipoDeReceita(contexto, tpRbsn);
  if (!receita) coletor.erro("VSN-026", campo, `Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN=${tpRbsn} na data '${data}'.`);
  return { classificacao, receita };
}

function avaliarAtividade(contexto: Contexto, texto: string | undefined, receita: Linha | undefined, coletor: Coletor): Atividade {
  const codigo = codigoDeAtividade(contexto, texto);
  if (codigo === undefined) return { codigo, linha: undefined, admissivel: false };
  const { catalogo, data } = contexto;
  const linha = recente(catalogo.vigentes("atividades", data).filter((a) => coluna(a, "cativsn") === codigo));
  const tipos = contexto.nucleo.por("tiposDfe", "tipo", contexto.tpDoc).filter((t) => vigente(t, data));
  const admissivel = !!linha && catalogo.vigentes("tiposDfeAtividades", data).some((v) => v["atsnId"] === linha["id"] && tipos.some((t) => t["id"] === v["tpdfId"]));
  if (admissivel && receita && linha["inNaoTributavel"] === true && receita["inVedadoNaoTributavel"] === true) {
    coletor.erro("VSN-023", "cAtivSN", `O código de atividade '${codigo}' (Operações não Tributáveis) é incompatível com cClassTrib de tpRBSN=${coluna(receita, "cd")}.`);
  }
  return { codigo, linha, admissivel };
}

function exigirDaLinha(escolha: Escolha, codigo: string, campo: string, coletor: Coletor): void {
  const anexo = escolha.anexo ?? "null";
  const sem = escolha.tipo === "SEM_REDISTRIBUICAO" && !escolha.semAusente;
  const detalhe =
    escolha.tipo === "PAR_UNICO"
      ? `A alíquota ${campo} do anexo ${anexo} é exigida para o cálculo do item e não está na linha de alíquotas.`
      : `A alíquota ${campo} do anexo ${anexo} (par ${sem ? "sem" : "com"} redistribuição do ISS, regra ${escolha.regra ?? "null"}) é exigida para o cálculo do item e não está na linha de alíquotas.`;
  coletor.noPonteiro(codigo, `#/aliquotasEfetivas/${escolha.caminho ?? "null"}/${campo}`, detalhe);
}

function daLinha(item: Item, atividade: Atividade, exigeCbs: boolean, exigeIbs: boolean, linhas: Linhas, informados: Fatos, coletor: Coletor): Aliquotas {
  const cAtivSN = atividade.codigo ?? null;
  const a = atividade.linha;
  if (!a) return { resolucao: resolucaoDe(item.numero, { cAtivSN, motivo: "ATIVIDADE_DESCONHECIDA" }) };
  const { contexto } = coletor;
  const fatos = new Map(informados);
  let avisos: string[] = [];
  if (atividade.admissivel) {
    const iss = avaliarIss(contexto.vocabulario === "NFSE", a, item, fatos);
    for (const r of iss.recusas) coletor.erro(r.codigo, r.campo, r.detalhe);
    avisos = iss.avisos;
  }
  const escolha = escolher(contexto.catalogo, contexto.data, a, atividade.admissivel, linhas, fatos);
  if (escolha.motivo === "FATOR_R_AUSENTE") {
    coletor.noPonteiro("VSN-040", "#/aliquotasEfetivas/fatorR", `O fatorR é exigido: a atividade ${cAtivSN ?? "null"} é sujeita ao fator "r" (Anexo III ou V).`);
  }
  if (escolha.semAusente) {
    avisos.push(`Par sem redistribuição do ISS ausente no anexo ${escolha.anexo ?? "null"}; aplicado o par com redistribuição, igual quando o ISS não passa do teto.`);
  }
  const pCbs = escolha.par?.pCbs;
  const pIbs = escolha.par?.pIbs;
  if (escolha.caminho !== undefined) {
    if (exigeCbs && !pCbs) exigirDaLinha(escolha, "VSN-004", "pCBSSN", coletor);
    if (exigeIbs && !pIbs) exigirDaLinha(escolha, "VSN-006", "pIBSSN", coletor);
  }
  const resolucao = resolucaoDe(item.numero, {
    cAtivSN,
    anexoAplicado: escolha.anexo ?? null,
    tipoAliquota: escolha.tipo ?? null,
    regraAliquota: escolha.regra ?? null,
    pIBSSN: pIbs?.simples() ?? null,
    pCBSSN: pCbs?.simples() ?? null,
    motivo: escolha.motivo,
    avisos,
  });
  return { pIbs, pCbs, resolucao };
}

function motivoDeNaoCalculo(contexto: Contexto, atividade: Atividade): MotivoNaoCalculo | undefined {
  const { catalogo } = contexto;
  const { codigo } = atividade;
  if (codigo === undefined) return catalogo.motivo("CATIVSN_AUSENTE");
  if (!atividade.linha) return catalogo.motivo("CATIVSN_DESCONHECIDO", [codigo]);
  if (atividade.admissivel) return undefined;
  return catalogo.motivo("CATIVSN_INADMISSIVEL_NO_DOCUMENTO", [codigo, contexto.sigla || "informado", String(contexto.tpDoc)]);
}

function comErros(numero: number, coletor: Coletor, resolucao: ResolucaoItem | undefined): Processado {
  return { numero, objeto: { nObj: numero, estadoItem: coletor.estado, erros: coletor.erros }, resolucao };
}

export function processar(contexto: Contexto, fonte: Fonte, item: Item, indice: number): Processado {
  const coletor = new Coletor(contexto, indice);
  const numero = item.numero ?? indice + 1;
  if (item.numero === undefined) coletor.erro("VSN-010", "numero", "O número do item é obrigatório.");
  const informada = informado(item.classificacao);
  const codigo = informada === undefined ? undefined : aparado(informada);
  if (codigo !== undefined && naoImplementado(contexto, codigo)) {
    coletor.estado = "NAO_IMPLEMENTADO";
    coletor.noPonteiro("VSN-027", coletor.ponteiro("cClassTrib"), `A classificação tributária '${codigo}' ainda não possui tratamento implementado no cálculo do Simples Nacional na data '${contexto.data}'. Essa funcionalidade está prevista no roadmap e será disponibilizada em versão futura.`);
    const cAtivSN = codigoDeAtividade(contexto, item.atividade) ?? null;
    return comErros(numero, coletor, fonte.tipo === "linha" ? resolucaoDe(item.numero, { cAtivSN, motivo: "ITEM_NAO_IMPLEMENTADO" }) : undefined);
  }
  const ncm = contexto.ncmZero && (item.ncm === "00" || item.ncm === "00000000") ? undefined : item.ncm;
  const { nbs } = item;
  const baseCalculo = coletor.valor(item.baseCalculo, "baseCalculo", "VSN-001", "VSN-002");
  const formada = coletor.nomenclatura(estrutura(contexto.nucleo, ncm, nbs, contexto.data));
  let seletivo: Decimal | undefined;
  if (contexto.admiteSeletivo) seletivo = coletor.valor(item.seletivo, "valorImpostoSeletivo", "VSN-003", "VSN-003");
  else coletor.seletivoNaoAdmitido(item.seletivo);
  const classificado = classificar(contexto, item.classificacao, coletor);
  const receita = classificado?.receita;
  if (classificado && formada && !coletor.erros.length) {
    coletor.nomenclatura(porClassificacao(contexto.nucleo, contexto.sigla, classificado.classificacao, ncm, nbs, contexto.data));
  }
  const calcula = contexto.regime["inCalculaTributos"] === true;
  let atividade: Atividade = { codigo: undefined, linha: undefined, admissivel: false };
  let aliquotas: Aliquotas = {};
  if (calcula) {
    atividade = avaliarAtividade(contexto, item.atividade, receita, coletor);
    const cbs = !!atividade.linha && atividade.admissivel && receita?.["inExigeAliquota"] === true;
    const ibs = cbs && contexto.regime["inGeraIbs"] === true;
    if (fonte.tipo === "informadas") {
      aliquotas.pCbs = coletor.aliquota(item.pCbs, cbs, "pCBSSN", "VSN-004", "VSN-005");
      aliquotas.pIbs = coletor.aliquota(item.pIbs, ibs, "pIBSSN", "VSN-006", "VSN-007");
    } else if (fonte.tipo === "linha") {
      aliquotas = daLinha(item, atividade, cbs, ibs, fonte.linhas, fonte.fatos, coletor);
    }
  }
  if (coletor.erros.length) return comErros(numero, coletor, aliquotas.resolucao);
  if (!receita || !baseCalculo) {
    coletor.estado = "FALHA_TECNICA";
    coletor.noPonteiro("VSN-999", coletor.ponteiro(), "Falha no cálculo do item");
    return comErros(numero, coletor, aliquotas.resolucao);
  }
  const insumo: Insumo = {
    regime: contexto.regime,
    receita,
    baseCalculo,
    seletivo,
    pIbs: aliquotas.pIbs,
    pCbs: aliquotas.pCbs,
    compra: contexto.compra,
    casas: contexto.casas,
  };
  const motivoEstado = calcula ? motivoDeNaoCalculo(contexto, atividade) : contexto.catalogo.motivo("REGIME_SOMENTE_RECEITA");
  const [tribCalc, tributos] = motivoEstado ? semCalculo(insumo) : calcularTributos(insumo);
  const objeto = semAusentes<ObjetoSimples>({
    nObj: numero,
    estadoItem: motivoEstado ? "NAO_CALCULADO" : "CALCULADO",
    motivoEstado,
    tribCalc,
    erros: undefined,
  });
  return { numero, objeto, resolucao: aliquotas.resolucao, tributos };
}
