import { Decimal } from "../nucleo/decimal.js";
import { aliquotaPublicada, paraFracao, paraPercentual, valorFiscal } from "../nucleo/formato.js";
import type { LinhaClassificacao, LinhaTratamento } from "../nucleo/linhas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import type { Diferimento, Reducao } from "../tipos.js";
import type { Classificado, ItemCompleto } from "./classificar.js";
import { COMBUSTIVEL, escolherAliquota, SEM_COMBUSTIVEL, type AliquotaEscolhida } from "./escolha-da-aliquota.js";
import { AUSENTES, avaliarFormula, naoNegativo, temExpressao, type Variaveis } from "./formulas.js";
import { monofasiaDoTributo, type Monofasia } from "./monofasia.js";
import { situacao } from "./situacoes.js";

const { ZERO, UM } = Decimal;
const DIFERIMENTO_DO_COMBUSTIVEL = Decimal.criar(100n, 2);
const CITA_A_ALIQUOTA = /\baliquota\b/;

export interface ContextoDoCalculo {
  data: string;
  codigoUf: number;
  municipio: number;
  tpEnteGov: number | undefined;
  redutorCompraGov: Decimal;
}

export interface PedidoDoTributo {
  tributo: number;
  item: ItemCompleto;
  classificado: Classificado;
  contexto: ContextoDoCalculo;
  impostoSeletivo: Decimal;
}

export interface TributoCalculado {
  reducao?: Reducao<Decimal>;
  compraGov?: { aliquota: Decimal; valor: Decimal };
  regular?: { cst: string; cClassTrib: string; aliquota: Decimal; devido: Decimal };
  diferimento?: Diferimento<Decimal>;
  monofasia: Monofasia;
  devido: Decimal;
  aliquota: Decimal | undefined;
  base: Decimal;
}

interface Apuracao {
  escolhida: AliquotaEscolhida;
  reducao: Decimal | undefined;
  aliquota: Decimal | undefined;
  efetiva: Decimal | undefined;
  base: Decimal;
  calculado: Decimal;
  devido: Decimal;
  diferimento: Diferimento<Decimal> | undefined;
}

const publicarFracao = (fracao: Decimal): Decimal => paraFracao(aliquotaPublicada(paraPercentual(fracao)));

function percentualDeReducao(
  tabelas: TabelasDoMotor,
  classificacao: LinhaClassificacao,
  tributo: number,
  data: string,
): Decimal {
  const reducao = tabelas
    .por("percentuaisReducao", "classificacao", classificacao.id)
    .find((linha) => linha.tributo === tributo && vigente(linha, data));
  if (!reducao) throw tabelas.erro("PercentualReducaoNaoEncontrado", classificacao.id, data);
  return paraFracao(tabelas.decimal(reducao.valor));
}

function aliquotaDaFormula(
  formula: string | null,
  escolhida: AliquotaEscolhida,
  variaveis: Variaveis,
): Decimal | undefined {
  const pelaFormula = () =>
    temExpressao(formula) ? avaliarFormula(formula, { ...variaveis, aliquota: escolhida.valor }) : undefined;
  const informadaPrevalece = escolhida.informada && !CITA_A_ALIQUOTA.test(formula ?? "");
  const aliquota = informadaPrevalece ? escolhida.valor : pelaFormula();
  return escolhida.emPercentual ? publicarFracao(aliquota!) : aliquota;
}

function aliquotaEfetiva(formula: string | null, emPercentual: boolean, variaveis: Variaveis): Decimal | undefined {
  if (!temExpressao(formula)) return undefined;
  const efetiva = avaliarFormula(formula, variaveis);
  return emPercentual ? publicarFracao(efetiva) : efetiva;
}

function baseDeCalculo(tratamento: LinhaTratamento, variaveis: Variaveis): Decimal {
  const exata = avaliarFormula(tratamento.baseCalculo, variaveis);
  return naoNegativo(tratamento.possuiMonofasia ? exata : valorFiscal(exata));
}

function diferimento(
  tratamento: LinhaTratamento,
  variaveis: Variaveis,
  tributoExato: Decimal,
): Diferimento<Decimal> | undefined {
  const { percentualDiferimento, valorDiferimento } = tratamento;
  if (!temExpressao(percentualDiferimento) || !temExpressao(valorDiferimento)) return undefined;
  const doCalculado = { ...variaveis, tributoCalculado: valorFiscal(tributoExato) };
  const percentual = publicarFracao(avaliarFormula(percentualDiferimento, doCalculado));
  const doExato = { ...variaveis, percentualDiferimento: percentual, tributoCalculado: tributoExato };
  const vDif = valorFiscal(avaliarFormula(valorDiferimento, doExato));
  return { pDif: paraPercentual(percentual), vDif };
}

function apurar(pedido: PedidoDoTributo, escolhida: AliquotaEscolhida, reducao: Decimal | undefined): Apuracao {
  const { item, classificado, contexto, impostoSeletivo } = pedido;
  const { tratamento } = classificado.calculo;
  const semCombustivel = { ...AUSENTES, quantidade: item.quantidade, percentualReducao: reducao };
  const comuns = {
    ...semCombustivel,
    ...(escolhida.combustivel ? COMBUSTIVEL : SEM_COMBUSTIVEL),
    percentualDiferimento: escolhida.combustivel ? DIFERIMENTO_DO_COMBUSTIVEL : undefined,
  };
  const aliquota = aliquotaDaFormula(tratamento.aliquota, escolhida, comuns);
  const comRedutor = { ...comuns, aliquota, pRedutorCompraGov: contexto.redutorCompraGov };
  const efetiva = aliquotaEfetiva(tratamento.aliquotaEfetiva, escolhida.emPercentual, comRedutor);
  const doItem = {
    aliquota,
    aliquotaEfetiva: efetiva,
    impostoSeletivoInformado: item.impostoSeletivo?.impostoInformado,
    baseCalculoInformada: item.baseCalculo,
    impostoSeletivoCalculado: impostoSeletivo,
  };
  const base = baseDeCalculo(tratamento, { ...comuns, ...doItem });
  const variaveis = { ...comuns, ...doItem, baseCalculo: base };
  const exato = avaliarFormula(tratamento.tributoCalculado, variaveis);
  const calculado = valorFiscal(exato);
  const daFormula = temExpressao(tratamento.tributoDevido)
    ? valorFiscal(avaliarFormula(tratamento.tributoDevido, { ...variaveis, tributoCalculado: calculado }))
    : undefined;
  const diferido = diferimento(tratamento, { ...semCombustivel, ...doItem, baseCalculo: base }, exato);
  const devido = diferido ? naoNegativo(calculado.menos(diferido.vDif)) : daFormula!;
  return { escolhida, reducao, aliquota, efetiva, base, calculado, devido, diferimento: diferido };
}

function regularDoTributo(
  { cst, cClassTrib }: { cst: string; cClassTrib: string },
  { aliquota, reducao, escolhida, base }: Apuracao,
): NonNullable<TributoCalculado["regular"]> {
  const reduzida = reducao ? aliquota!.vezes(UM.menos(reducao)) : aliquota!;
  const efetiva = escolhida.emPercentual ? publicarFracao(reduzida) : reduzida;
  const publicada = escolhida.emPercentual ? paraPercentual(efetiva) : efetiva;
  return { cst, cClassTrib, aliquota: publicada, devido: valorFiscal(base.vezes(efetiva)) };
}

function montarTributo(tabelas: TabelasDoMotor, pedido: PedidoDoTributo, apuracao: Apuracao): TributoCalculado {
  const { item, classificado, contexto } = pedido;
  const { classificacao } = classificado.calculo;
  const { escolhida, reducao, aliquota, efetiva, base, devido } = apuracao;
  const regular = classificado.usaTributacaoRegular;
  const { emPercentual } = escolhida;
  const { gRed } = tabelas.um("situacoesTributarias", "id", classificacao.situacao)!;
  const monofasia = monofasiaDoTributo({
    ...apuracao,
    classificacao,
    quantidade: item.quantidade,
    combustivel: escolhida.combustivel ? COMBUSTIVEL : SEM_COMBUSTIVEL,
  });
  const nominal = emPercentual && aliquota ? paraPercentual(aliquota) : aliquota;
  const tributo: TributoCalculado = {
    monofasia,
    devido: regular ? ZERO : devido,
    aliquota: regular ? ZERO : nominal,
    base,
  };
  const exibeReducao = gRed && !(regular && contexto.tpEnteGov === undefined);
  if (exibeReducao && reducao && efetiva) {
    const pAliqEfet = emPercentual ? paraPercentual(efetiva) : efetiva;
    tributo.reducao = { pRedAliq: paraPercentual(reducao), pAliqEfet };
  }
  if (contexto.tpEnteGov !== undefined) tributo.compraGov = { aliquota: paraPercentual(efetiva!), valor: devido };
  if (regular) tributo.regular = regularDoTributo(item.tributacaoRegular!, apuracao);
  if (apuracao.diferimento) tributo.diferimento = apuracao.diferimento;
  return tributo;
}

export function calcularTributo(tabelas: TabelasDoMotor, pedido: PedidoDoTributo): TributoCalculado | undefined {
  const { tributo, item, classificado, contexto } = pedido;
  const { classificacao, tratamento } = classificado.calculo;
  const doItem = situacao(tabelas, item.cst, tributo, contexto.data);
  if (tratamento.possuiAjuste) throw tabelas.erro("ErroFaltaImplementacao", classificacao.codigo);
  const reducao = tratamento.possuiPercentualReducao
    ? percentualDeReducao(tabelas, classificacao, tributo, contexto.data)
    : undefined;
  const apuracao = apurar(pedido, escolherAliquota(tabelas, pedido), reducao);
  if (!doItem!.gIBSCBS) return undefined;
  return montarTributo(tabelas, pedido, apuracao);
}
