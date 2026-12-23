import { avaliar } from "../nucleo/avaliador.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { aliquotaPublicada, paraFracao, paraPercentual, valorFiscal } from "../nucleo/formato.js";
import type { Base, Linha } from "../nucleo/tabelas.js";
import * as c from "./consultas-base.js";
import { adValoremServico } from "./ad-valorem-servico.js";
import { aliquotaPadrao } from "./aliquota-padrao.js";
import type { Classificado } from "./classificar.js";
import type { Item } from "./formas.js";

const { ZERO, UM } = Decimal;
const CEM = Decimal.criar(100n, 0);
const PBIO = Decimal.criar(30n, 0);
const VARIACAO_EAC = Decimal.criar(5n, 0);
const ALIQUOTA_EAC = Decimal.criar(1922n, 4);
const ALIQUOTA_GASOLINA_A = Decimal.criar(7925n, 4);

export interface Etapa {
  quantidade: Decimal;
  aliquota: Decimal;
  valor: Decimal;
}
export interface Monofasia {
  padrao?: Etapa;
  retencao?: Etapa;
  retido?: Etapa;
  diferido?: { percentual: Decimal; valor: Decimal };
}
export interface Tributo {
  reducao?: { pRedAliq: Decimal; pAliqEfet?: Decimal };
  compraGov?: { aliquota: Decimal; valor: Decimal };
  regular?: { cst: string; cClassTrib: string; aliquota: Decimal; devido: Decimal };
  diferimento?: { pDif: Decimal; vDif: Decimal };
  monofasia: Monofasia;
  devido: Decimal;
  aliquota: Decimal | undefined;
  base: Decimal;
}

export interface Contexto {
  data: string;
  codigoUf: number;
  municipio: number;
  tpEnteGov: number | undefined;
  redutorCompraGov: Decimal;
}

const publicarFracao = (f: Decimal): Decimal => paraFracao(aliquotaPublicada(paraPercentual(f)));

function variaveis(pares: Record<string, Decimal | undefined>): Map<string, Decimal> {
  return new Map(Object.entries(pares).map(([k, v]) => [k, v ?? ZERO]));
}

const NOMES = [
  "aliquotaPadraoOuReferencia",
  "aliquotaReferencia",
  "aliquotaAdValorem",
  "aliquotaAdRem",
  "ajuste",
  "redutor",
];
const AUSENTES = Object.fromEntries(NOMES.map((n) => [n, undefined]));

function padrao(b: Base, ctx: Contexto, tributo: number): Decimal {
  const uf = tributo === c.TRIBUTO.IBSUF ? ctx.codigoUf : null;
  const municipio = tributo === c.TRIBUTO.IBSMUN ? ctx.municipio : null;
  return paraFracao(aliquotaPadrao(b, tributo, uf, municipio, ctx.data));
}

function informada(tributo: number, item: Item): Decimal | undefined {
  const a = item.aliquotasNominais;
  return tributo === c.TRIBUTO.CBS ? a?.cbs : tributo === c.TRIBUTO.IBSUF ? a?.ibsEstadual : a?.ibsMunicipal;
}

export function calcularCbsIbs(b: Base, tributo: number, ctx: Contexto, item: Item, cls: Classificado, seletivoCalculado: Decimal): Tributo | undefined {
  const t: Linha = cls.tratamento;
  const cl = cls.classificacao;
  const situacao = c.situacao(b, item.cst, tributo, ctx.data);
  if (t["possuiAjuste"]) throw b.erro("ErroFaltaImplementacao", cl["codigo"]);
  let reducao: Decimal | undefined;
  if (t["possuiPercentualReducao"]) {
    const r = b.por("percentuaisReducao", "classificacao", cl["id"]).find((l) => l["tributo"] === tributo && l["inicio"] <= ctx.data && (l["fim"] === null || ctx.data <= l["fim"]));
    if (!r) throw b.erro("PercentualReducaoNaoEncontrado", cl["id"], ctx.data);
    reducao = paraFracao(b.decimal(r["valor"]));
  }
  const quantidade = item.quantidade!;
  const nominal = informada(tributo, item);
  let valor: Decimal | undefined;
  let principal: Decimal | undefined;
  let secundaria: Decimal | undefined;
  let variacao: Decimal | undefined;
  let pBio: Decimal | undefined;
  let pDif: Decimal | undefined;
  let aplicada = false;
  let porCem = false;
  const usar = (banco: () => Decimal): void => {
    if (nominal) {
      valor = paraFracao(nominal);
      aplicada = true;
    } else valor = banco();
    porCem = true;
  };
  const tipo: string = cl["codigo"] === "510001" ? "Padrão" : cl["tipoAliquota"];
  const fixa = (mensagem: string) => (): Decimal => {
    const v = c.adValoremClassificacao(b, tributo, cl["id"], ctx.data);
    if (!v) throw erroGenerico(`${mensagem} não encontrada em ${ctx.data}`);
    return paraFracao(v);
  };
  switch (tipo) {
    case "Padrão":
      usar(() => padrao(b, ctx, tributo));
      break;
    case "Uniforme nacional (referência)":
      usar(() => {
        const r = c.aliquotaReferencia(b, tributo, ctx.data);
        if (!r) throw b.erro("AliquotaReferenciaNaoEncontrada", tributo, ctx.data);
        return paraFracao(r);
      });
      break;
    case "Uniforme setorial":
      if (t["possuiMonofasia"]) {
        principal = ALIQUOTA_GASOLINA_A;
        secundaria = ALIQUOTA_EAC;
        pBio = paraFracao(PBIO);
        pDif = paraFracao(CEM);
        variacao = VARIACAO_EAC;
      } else usar(() => {
        const v = adValoremServico(b, item.nbs, tributo, cl["id"], ctx.data);
        return v ? paraFracao(v) : fixa("Alíquota uniforme setorial")();
      });
      break;
    case "Fixa":
      usar(fixa("Alíquota fixa"));
      break;
    case "Sem alíquota":
      if (nominal) usar(() => ZERO);
      else valor = ZERO;
      break;
    case "Alíquotas Combinadas (Ad Valorem e Ad Rem)":
      break;
    default:
      throw b.erro("TipoAliquotaDesconhecido", tipo, cls.desoneracao ? item.tributacaoRegular!.cClassTrib : null, cls.desoneracao ? item.tributacaoRegular!.cst : null);
  }

  const monofasica = {
    aliquotaAdRemPrincipal: principal,
    aliquotaAdRemSecundaria: secundaria,
    variacaoPontoPercentual: variacao,
    pBio,
  };
  const expr = (nome: string): string | undefined => {
    const e = t[nome] as string | null;
    return e && e.trim() ? e : undefined;
  };
  const exprAliquota = expr("aliquota");
  let aliq: Decimal | undefined;
  if (aplicada && !(exprAliquota && /\baliquota\b/.test(exprAliquota))) aliq = valor;
  else if (exprAliquota) {
    aliq = avaliar(exprAliquota, variaveis({ ...AUSENTES, ...monofasica, percentualDiferimento: pDif, aliquota: valor, quantidade, percentualReducao: reducao }));
  }
  if (porCem) aliq = publicarFracao(aliq!);
  let efetiva: Decimal | undefined;
  const exprEfetiva = expr("aliquotaEfetiva");
  if (exprEfetiva) {
    efetiva = avaliar(exprEfetiva, variaveis({ ...AUSENTES, ...monofasica, percentualDiferimento: pDif, quantidade, aliquota: aliq, percentualReducao: reducao, pRedutorCompraGov: ctx.redutorCompraGov }));
    if (porCem) efetiva = publicarFracao(efetiva);
  }
  const comuns: Record<string, Decimal | undefined> = {
    ...AUSENTES,
    ...monofasica,
    percentualDiferimento: pDif,
    quantidade,
    aliquota: aliq,
    aliquotaEfetiva: efetiva,
    impostoSeletivoInformado: item.impostoSeletivo ? (item.impostoSeletivo.impostoInformado ?? ZERO) : undefined,
    baseCalculoInformada: item.baseCalculo,
    impostoSeletivoCalculado: seletivoCalculado,
    percentualReducao: reducao,
  };
  let base = avaliar(t["baseCalculo"], variaveis(comuns));
  if (!t["possuiMonofasia"]) base = valorFiscal(base);
  if (base.sinal() < 0) base = ZERO;
  comuns["baseCalculo"] = base;
  const exato = avaliar(t["tributoCalculado"], variaveis(comuns));
  const calculado = valorFiscal(exato);
  let devido: Decimal | undefined;
  const exprDevido = expr("tributoDevido");
  if (exprDevido) devido = valorFiscal(avaliar(exprDevido, variaveis({ ...comuns, tributoCalculado: calculado })));
  let percentualDif: Decimal | undefined;
  let valorDif: Decimal | undefined;
  const exprPercentualDif = expr("percentualDiferimento");
  const exprValorDif = expr("valorDiferimento");
  if (exprPercentualDif && exprValorDif) {
    const semMono = { ...comuns };
    for (const k of Object.keys(monofasica)) delete semMono[k];
    delete semMono["percentualDiferimento"];
    percentualDif = publicarFracao(avaliar(exprPercentualDif, variaveis({ ...semMono, tributoCalculado: calculado })));
    valorDif = valorFiscal(avaliar(exprValorDif, variaveis({ ...semMono, percentualDiferimento: percentualDif, tributoCalculado: exato })));
    devido = calculado.menos(valorDif);
    if (devido.sinal() < 0) devido = ZERO;
  }
  if (!situacao!["gIBSCBS"]) return undefined;

  const regular = cls.desoneracao;
  const gRed = b.um("situacoesTributarias", "id", cl["situacao"])!["gRed"] as boolean;
  const monofasia: Monofasia = {};
  const d = devido!;
  if (cl["gMonoPadrao"]) {
    monofasia.padrao = {
      quantidade: !cl["gMonoRet"] ? quantidade : paraFracao(quantidade.vezes(variacao!)),
      aliquota: aliquotaPublicada((!cl["gMonoRet"] ? aliq : efetiva)!),
      valor: calculado,
    };
  }
  if (cl["gMonoReten"]) monofasia.retencao = { quantidade: quantidade.vezes(PBIO.dividir(CEM.menos(PBIO))), aliquota: aliquotaPublicada(efetiva!), valor: d };
  if (cl["gMonoRet"]) monofasia.retido = { quantidade, aliquota: aliquotaPublicada(aliq!), valor: d };
  if (cl["gMonoDif"]) monofasia.diferido = { percentual: aliquotaPublicada(paraPercentual(calculado.menos(d).dividir(calculado))), valor: calculado.menos(d) };

  const saida: Tributo = {
    monofasia,
    devido: regular ? ZERO : d,
    aliquota: regular ? ZERO : porCem && aliq ? paraPercentual(aliq) : aliq,
    base,
  };
  if (gRed && !(regular && ctx.tpEnteGov === undefined) && reducao && efetiva) {
    saida.reducao = { pRedAliq: paraPercentual(reducao), pAliqEfet: porCem ? paraPercentual(efetiva) : efetiva };
  }
  if (ctx.tpEnteGov !== undefined) saida.compraGov = { aliquota: paraPercentual(efetiva!), valor: d };
  if (regular) {
    let e = aliq!;
    if (t["possuiPercentualReducao"] && reducao) e = e.vezes(UM.menos(reducao));
    if (porCem) e = publicarFracao(e);
    saida.regular = {
      cst: item.tributacaoRegular!.cst,
      cClassTrib: item.tributacaoRegular!.cClassTrib,
      aliquota: porCem ? paraPercentual(e) : e,
      devido: valorFiscal(base.vezes(e)),
    };
  }
  if (valorDif && percentualDif) saida.diferimento = { vDif: valorDif, pDif: paraPercentual(percentualDif) };
  return saida;
}
