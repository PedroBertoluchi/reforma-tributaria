import { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { moeda } from "../nucleo/formato.js";
import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";
import { calcularUnificada } from "../base/unificada.js";
import * as c from "./consultas-base.js";
import { adValoremServico, incideAdValoremServico } from "./ad-valorem-servico.js";
import type { Item, Operacao } from "./formas.js";

export interface Seletivo {
  adValorem: Decimal | undefined;
  adRem: Decimal | undefined;
  unidade: string | undefined;
}
export interface Classificado {
  classificacao: Linha;
  tratamento: Linha;
  desoneracao: boolean;
  classificacaoMemoria: Linha;
  tratamentoMemoria: Linha;
  is: { classificacao: Linha; tratamento: Linha; aliquota: Seletivo } | undefined;
}

export interface Dfe {
  id: number;
  tipo: number;
  sigla: string;
  chave: string;
  permiteNcmZero: boolean;
}

const SIGLAS: Record<string, string> = { NFEABI: "NFe ABI", NFE: "NFe", NFCE: "NFCe", CTE: "CTe", CTEOS: "CTe OS", CTESIMPLIFICADO: "CT-e Simplificado", BPE: "BPe", BPETA: "BPe TA", BPETM: "BPe TM", NF3E: "NF3e", NFSE: "NFSe", NFSEVIA: "NFSe Via", NFCOM: "NFCom", DERE: "DERE", DIR: "DIR", DUIMP: "Duimp", NFAG: "NFAg", NFGAS: "NFGas" };
const valorDaMensagem = (v: Decimal): string => (v.semZeros().escala <= 2 ? moeda(v) : v.simples());
const branco = (s: string | undefined): boolean => s === undefined || s.trim() === "";
export const normalizarSigla = (s: string): string => s.toUpperCase().replace(/[\s\-_]/g, "");

export function tipoDfe(b: Base, tpDoc: number | undefined, data: string): Dfe | undefined {
  if (tpDoc === undefined) return undefined;
  const t = b.um("tiposDfe", "tipo", tpDoc, data);
  if (!t) throw b.erro("TipoDfeNaoEncontrado", tpDoc, data);
  if (!t["possuiTratamento"]) throw b.erro("TipoDfeNaoTratado", t["tipo"], t["sigla"]);
  return { id: t["id"], tipo: t["tipo"], sigla: t["sigla"], chave: normalizarSigla(t["sigla"]), permiteNcmZero: t["permiteNcmZero"] };
}

function validarVinculoDfe(b: Base, dfe: Dfe | undefined, cl: Linha, data: string): void {
  if (!dfe) return;
  const vinculado = b.por("tiposDfeClassificacoes", "classificacao", cl["id"]).some((l) => l["tipoDfe"] === dfe.id && vigente(l, data));
  if (!vinculado) throw b.erro("ClassificacaoTributariaNaoVinculadaTipoDfe", cl["codigo"], dfe.tipo, "CBS e IBS");
}

function validarAplicavel(b: Base, tipo: "ncm" | "nbs", codigo: string | undefined, cl: Linha, data: string): void {
  const completo = codigo?.length === (tipo === "ncm" ? 8 : 9);
  if (!completo && c.temAnexo(b, tipo, cl["id"], data)) throw b.erro(tipo === "ncm" ? "NcmCompletoNaoInformado" : "NbsCompletoNaoInformado");
  if (completo) c.criticarAnexo(b, tipo, codigo, cl["id"], cl["codigo"], data);
}

function nomenclaturaExigida(b: Base, dfe: Dfe, cl: Linha, data: string): "NCM" | "NBS" | "MISTO" | "SEM" {
  const compativel = b
    .por("tiposDfeClassificacoes", "classificacao", cl["id"])
    .some((l) => vigente(l, data) && normalizarSigla(b.um("tiposDfe", "id", l["tipoDfe"])?.["sigla"] ?? "") === dfe.chave);
  if (!compativel) return "SEM";
  const ncm = c.temAnexo(b, "ncm", cl["id"], data);
  const nbs = c.temAnexo(b, "nbs", cl["id"], data);
  const usaNcm = ["NFSE", "NFE", "NFCE"].includes(dfe.chave);
  const usaNbs = dfe.chave === "NFSE";
  if (cl["codigo"] === "200038" || cl["codigo"] === "515001") return dfe.chave === "NFE" || dfe.chave === "NFCE" ? "NCM" : usaNbs ? "NBS" : "SEM";
  if (usaNcm && !usaNbs) return ncm ? "NCM" : "SEM";
  if (usaNbs) return ncm && nbs ? "MISTO" : ncm ? "NCM" : nbs ? "NBS" : "SEM";
  return "SEM";
}

function validarNomenclatura(b: Base, dfe: Dfe, cl: Linha, ncm: string | undefined, nbs: string | undefined, data: string): void {
  const exigida = nomenclaturaExigida(b, dfe, cl, data);
  const incompativel = (tipo: string): Error => b.erro("NomenclaturaIncompativelTipoDfe", tipo, cl["codigo"], SIGLAS[dfe.chave]);
  const exigir = (tipo: "ncm" | "nbs", valor: string | undefined): void => {
    if (valor?.length !== (tipo === "ncm" ? 8 : 9)) throw b.erro(tipo === "ncm" ? "NcmCompletoNaoInformado" : "NbsCompletoNaoInformado");
    c.criticarAnexo(b, tipo, valor, cl["id"], cl["codigo"], data);
  };
  if (exigida === "NCM") {
    if (!branco(nbs)) throw incompativel("NBS");
    exigir("ncm", ncm);
  } else if (exigida === "NBS") {
    if (!branco(ncm)) throw incompativel("NCM");
    exigir("nbs", nbs);
  } else if (exigida === "MISTO") {
    if (!branco(ncm)) exigir("ncm", ncm);
    else if (!branco(nbs)) exigir("nbs", nbs);
    else throw b.erro("NomenclaturaObrigatoriaNaoInformada", cl["codigo"], SIGLAS[dfe.chave]);
  } else {
    if (branco(ncm) && branco(nbs)) return;
    if (dfe.chave === "NFSE") {
      if (!branco(ncm)) throw incompativel("NCM");
    } else if (dfe.chave === "NFE" || dfe.chave === "NFCE") {
      if (!branco(nbs)) throw incompativel("NBS");
    } else if (!branco(ncm)) validarAplicavel(b, "ncm", ncm, cl, data);
    else validarAplicavel(b, "nbs", nbs, cl, data);
  }
}

function validarBase(b: Base, op: Operacao, item: Item, data: string): void {
  const comp = item.gComponentesBC;
  const is = item.impostoSeletivo;
  if (comp && Object.values(comp).some((v) => v !== undefined)) {
    const ncm = !branco(item.ncm);
    const nbs = !branco(item.nbs);
    const natureza = ncm === nbs ? undefined : ncm ? "BEM" : "SERVICO";
    const resultado = calcularUnificada(comp, Number(data.slice(0, 4)), natureza, op.tpDoc);
    const calculada = is ? resultado.baseIS : resultado.baseRG;
    if (calculada.sinal() < 0) {
      throw erroGenerico(is ? "A base de cálculo do Imposto Seletivo calculada a partir dos componentes é negativa" : "A base de cálculo calculada a partir dos componentes é negativa");
    }
    const alvo: { baseCalculo?: Decimal } = is ?? item;
    if (alvo.baseCalculo && alvo.baseCalculo.comparar(calculada) !== 0) throw b.erro("BaseCalculoComponentesInconsistente", valorDaMensagem(alvo.baseCalculo), valorDaMensagem(calculada));
    alvo.baseCalculo ??= calculada;
    return;
  }
  if (!is) {
    if (!item.baseCalculo) throw b.erro("BaseCalculoNaoInformada");
    return;
  }
  if (!is.baseCalculo) throw erroGenerico("A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo é informado");
  if (!item.baseCalculo) {
    item.baseCalculo = is.baseCalculo.mais(is.impostoInformado ?? Decimal.ZERO);
  } else if (is.impostoInformado) {
    if (item.baseCalculo.comparar(is.baseCalculo.mais(is.impostoInformado)) !== 0) throw b.erro("BaseCalculoInconsistente", item.baseCalculo, is.baseCalculo, is.impostoInformado);
  } else if (item.baseCalculo.comparar(is.baseCalculo) < 0) throw b.erro("BaseCalculoMenorBaseCalculoImpostoSeletivo", item.baseCalculo, is.baseCalculo);
}

function validarNominais(b: Base, item: Item, data: string): void {
  const a = item.aliquotasNominais;
  if (Number(data.slice(0, 4)) < 2027) {
    if (a && [a.cbs, a.ibsEstadual, a.ibsMunicipal, a.impostoSeletivo?.adValorem, a.impostoSeletivo?.adRem].some((v) => v !== undefined)) {
      throw b.erro("AliquotasNominaisInformadasIndevidamente");
    }
    return;
  }
  if (c.situacao(b, item.cst, c.TRIBUTO.CBS, data)?.["gIBSCBS"] !== true) return;
  if (!a || !a.cbs || !a.ibsEstadual || !a.ibsMunicipal) throw b.erro("AliquotasNominaisNaoInformadas");
}

function aliquotaSeletivo(b: Base, item: Item, data: string): Seletivo | undefined {
  const informadas = item.impostoSeletivo ? item.aliquotasNominais?.impostoSeletivo : undefined;
  if (informadas?.adRem && branco(item.impostoSeletivo!.unidade)) {
    throw erroGenerico("A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é informada pelo usuário");
  }
  let adValorem = informadas?.adValorem;
  let adRem = informadas?.adRem;
  let unidade = adRem ? item.impostoSeletivo!.unidade : undefined;
  if (!branco(item.ncm) && item.ncm!.length === 8) {
    adValorem ??= c.adValoremProduto(b, item.ncm!, data);
    if (!adRem) {
      const banco = c.adRemProduto(b, item.ncm!, data);
      if (banco) {
        adRem = banco.valor;
        unidade = banco.unidade;
      }
    }
  } else if (!branco(item.nbs) && item.nbs!.length === 9) {
    adValorem ??= adValoremServico(b, item.nbs, c.TRIBUTO.IS, undefined, data);
  }
  return adValorem || adRem ? { adValorem, adRem, unidade } : undefined;
}

export function classificar(b: Base, op: Operacao, item: Item, data: string, dfe: Dfe | undefined): Classificado {
  item.quantidade ??= Decimal.UM;
  item.unidade ??= "UN";
  if (dfe?.permiteNcmZero && (item.ncm === "00" || item.ncm === "00000000")) delete item.ncm;
  validarBase(b, op, item, data);
  const { ncm, nbs } = item;
  if (!branco(ncm) && !branco(nbs)) throw b.erro("NcmNbsSimultaneas");
  if (!branco(ncm) && !b.um("ncm", "codigo", ncm, data)) throw b.erro("NcmNaoEncontrada", ncm, data);
  if (!branco(nbs) && !b.um("nbs", "codigo", nbs, data)) throw b.erro("NbsNaoEncontrada", nbs, data);
  c.validarCst(b, item.cst, c.TRIBUTO.CBS, data);
  validarNominais(b, item, data);

  const obter = (codigo: string, cst: string): Linha => {
    const cl = c.classificacao(b, codigo, c.TRIBUTO.CBS, data);
    if (!(branco(ncm) && branco(nbs)) && c.cstDe(b, cl) !== cst) throw b.erro("ClassificacaoTributariaNaoVinculadaSituacaoTributaria", cl["codigo"], cst, "CBS e IBS");
    validarVinculoDfe(b, dfe, cl, data);
    return cl;
  };
  let classificacao = obter(item.cClassTrib, item.cst);
  let tratamento = c.tratamentoDe(b, classificacao["id"], data);
  const classificacaoMemoria = classificacao;
  const tratamentoMemoria = tratamento;
  let desoneracao = false;
  if (tratamento["exigeTributacaoRegular"]) {
    const tr = item.tributacaoRegular;
    if (!tr) throw b.erro("TributacaoRegularNaoInformada", item.cClassTrib, item.cst);
    classificacao = obter(tr.cClassTrib, tr.cst);
    tratamento = c.tratamentoDe(b, classificacao["id"], data);
    if (tratamento["incompativelComSuspensao"]) throw b.erro("IncompatibilidadeSuspensao", tr.cClassTrib, tr.cst);
    desoneracao = true;
  } else if (item.tributacaoRegular && dfe) {
    validarVinculoDfe(b, dfe, c.classificacao(b, item.tributacaoRegular.cClassTrib, c.TRIBUTO.CBS, data), data);
  }

  if (dfe) validarNomenclatura(b, dfe, classificacao, ncm, nbs, data);
  else {
    if (branco(ncm) && branco(nbs)) {
      validarAplicavel(b, "ncm", ncm, classificacao, data);
      validarAplicavel(b, "nbs", nbs, classificacao, data);
    }
    if (!branco(ncm) && branco(nbs)) validarAplicavel(b, "ncm", ncm, classificacao, data);
    if (!branco(nbs) && branco(ncm)) validarAplicavel(b, "nbs", nbs, classificacao, data);
  }

  let classificacaoIs: Linha | undefined;
  const is = item.impostoSeletivo;
  if (is) {
    c.validarCst(b, is.cst, c.TRIBUTO.IS, data);
    classificacaoIs = c.classificacao(b, is.cClassTrib, c.TRIBUTO.IS, data);
    if (c.cstDe(b, classificacaoIs) !== is.cst) throw b.erro("ClassificacaoTributariaNaoVinculadaSituacaoTributaria", classificacaoIs["codigo"], is.cst, "Imposto Seletivo");
  }
  const aliquota = aliquotaSeletivo(b, item, data);
  const tipo = !branco(ncm) ? "NCM" : "NBS";
  const codigo = !branco(ncm) ? ncm : nbs;
  if (dfe && dfe.chave !== "NFE" && dfe.chave !== "NFCE" && aliquota) throw b.erro("ImpostoSeletivoNaoAdmitidoTipoDfe", dfe.tipo, tipo, codigo);
  const incide = (): boolean => {
    if (ncm !== undefined && !branco(ncm) && ncm.length === 8) return c.incideAdValorem(b, ncm, data) || c.adRemProduto(b, ncm, data) !== undefined;
    return nbs !== undefined && !branco(nbs) && nbs.length === 9 && incideAdValoremServico(b, nbs, c.TRIBUTO.IS, data);
  };
  if (!aliquota && Number(data.slice(0, 4)) >= 2027 && incide()) {
    throw b.erro(is ? "AliquotaImpostoSeletivoNaoInformada" : "ImpostoSeletivoNaoInformado", tipo, codigo, data);
  }
  let seletivo: Classificado["is"];
  if (aliquota) {
    if (!is) throw b.erro("ImpostoSeletivoNaoInformado", tipo, codigo, data);
    if (aliquota.adRem) {
      if (!is.quantidade) throw erroGenerico("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem");
      if (is.quantidade.sinal() <= 0) throw erroGenerico("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem");
      if (is.unidade === undefined) throw erroGenerico("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem");
    }
    if (item.quantidade.sinal() <= 0) throw erroGenerico("A quantidade do item deve ser maior do que zero");
    seletivo = { classificacao: classificacaoIs!, tratamento: c.tratamentoDe(b, classificacaoIs!["id"], data), aliquota };
  }
  return { classificacao, tratamento, desoneracao, classificacaoMemoria, tratamentoMemoria, is: seletivo };
}
