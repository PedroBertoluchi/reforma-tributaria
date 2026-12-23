import type { AliquotaDoSeletivo, SemPercentualFixo, VarianteDoSeletivo } from "@bertoluchi/reforma-tributaria";
import type { Ajustes } from "../estado.js";
import {
  aliquotaDoSeletivo,
  CLASSIFICACAO_COMUM,
  CST_COMUM,
  type Contexto,
  type Motor,
  type Pedido,
  type Seletivo,
} from "../motor.js";
import { PRIMEIRO_ANO_DA_CBS } from "../datas.js";
import { decimalBr, lerQuantidade, lerTaxa, lerValor, percentualBr } from "../numeros.js";
import type { Opcao } from "../textos.js";
import type { Cena } from "./cena.js";
import type { Nota } from "./observacoes.js";

export interface SeletivoCobrado {
  semPercentualFixo: SemPercentualFixo | null;
  daLei: AliquotaDoSeletivo | null;
  oficial: boolean;
  variantes: VarianteDoSeletivo[];
  variante: VarianteDoSeletivo | undefined;
  taxaPadrao: string;
  adRemPadrao: string;
  porMaco: boolean;
  outraAliquota: boolean;
  falta: boolean;
  simulacao: boolean;
}

export interface CampoDoSeletivo {
  variantes: { opcoes: Opcao[]; escolhida: string } | null;
  mostraTaxa: boolean;
  taxa: string;
  taxaPadrao: string;
  podeVoltar: boolean;
  ajuda: Nota;
  macos: { visivel: boolean; valor: string };
}

type AliquotasDoPedido = Pick<
  SeletivoCobrado,
  "semPercentualFixo" | "daLei" | "oficial" | "variantes" | "variante" | "taxaPadrao" | "adRemPadrao" | "porMaco"
>;

const UNIDADE_DO_MACO = "VN";

function aliquotasDoPedido(motor: Motor, contexto: Contexto, pedido: Pedido, escolha: string): AliquotasDoPedido {
  const info = pedido.codigo ? aliquotaDoSeletivo(pedido.codigo, contexto.data) : null;
  const semPercentualFixo = info && "origem" in info ? info : null;
  const daLei = info && !("origem" in info) ? info : null;
  const oficial = motor.oficialDoSeletivo(contexto, pedido);
  const variantes = oficial ? [] : (daLei?.variantes ?? []);
  const variante = variantes[Number(escolha) - 1];
  const vigente = variante ?? daLei;
  const adRemPadrao = oficial?.adRem || (vigente?.adRem ?? "");
  return {
    semPercentualFixo,
    daLei,
    oficial: oficial !== null,
    variantes,
    variante,
    taxaPadrao: oficial?.adValorem ?? vigente?.adValorem ?? "",
    adRemPadrao,
    porMaco: Boolean(adRemPadrao) && daLei?.unidade === UNIDADE_DO_MACO,
  };
}

function preencherTaxas(seletivo: Seletivo, aliquotas: AliquotasDoPedido, ajustes: Ajustes, ano: number): void {
  const { oficial, taxaPadrao, adRemPadrao } = aliquotas;
  const digitada = lerTaxa(ajustes.taxas[ano] ?? "");
  const adRemDigitado = lerTaxa(ajustes.adRem);
  if (digitada !== null) seletivo.adValorem = digitada;
  else if (!oficial && taxaPadrao !== "") seletivo.adValorem = taxaPadrao;
  if (adRemDigitado !== null) seletivo.adRem = adRemDigitado;
  else if (!oficial && adRemPadrao) seletivo.adRem = adRemPadrao;
}

function preencherQuantidades(seletivo: Seletivo, aliquotas: AliquotasDoPedido, ajustes: Ajustes): void {
  const unidade = aliquotas.daLei?.unidade;
  if (aliquotas.adRemPadrao && unidade) {
    seletivo.unidade = unidade;
    const macos = lerQuantidade(ajustes.macos);
    seletivo.quantidade = macos && Number(macos) > 0 ? macos : "1";
  }
  const quantidade = lerQuantidade(ajustes.quantidade);
  if (quantidade) seletivo.quantidade = quantidade;
  const informado = lerValor(ajustes.informado);
  if (informado) seletivo.impostoInformado = informado;
}

function compararComPadrao(aliquotas: AliquotasDoPedido, ajustes: Ajustes, ano: number) {
  const { taxaPadrao, adRemPadrao } = aliquotas;
  const digitada = lerTaxa(ajustes.taxas[ano] ?? "");
  const adRemDigitado = lerTaxa(ajustes.adRem);
  const outraAliquota = digitada !== null && (taxaPadrao === "" || Number(digitada) !== Number(taxaPadrao));
  const outroAdRem = adRemDigitado !== null && Number(adRemDigitado) !== Number(adRemPadrao || "0");
  const falta = digitada === null && taxaPadrao === "" && !adRemPadrao && adRemDigitado === null;
  return { outraAliquota, falta, simulacao: outraAliquota || outroAdRem };
}

export function seletivoDoPedido(
  motor: Motor,
  contexto: Contexto,
  semSeletivo: Pedido,
  ajustes: Ajustes,
  ano: number,
): { pedido: Pedido; cobrado: SeletivoCobrado | null } {
  const pedido: Pedido = { ...semSeletivo };
  const base = ajustes.base || pedido.valor;
  const { classe } = ajustes;
  if (classe && ano >= PRIMEIRO_ANO_DA_CBS) {
    pedido.seletivo = { cst: motor.cstSeletivo(classe, contexto.data), cClassTrib: classe, base };
  }
  if (!motor.pagaSeletivo(contexto, pedido)) return { pedido, cobrado: null };
  const seletivo = (pedido.seletivo ??= { cst: CST_COMUM, cClassTrib: CLASSIFICACAO_COMUM, base });
  const aliquotas = aliquotasDoPedido(motor, contexto, pedido, ajustes.variante);
  preencherTaxas(seletivo, aliquotas, ajustes, ano);
  preencherQuantidades(seletivo, aliquotas, ajustes);
  return { pedido, cobrado: { ...aliquotas, ...compararComPadrao(aliquotas, ajustes, ano) } };
}

function ajudaDoCampo({ semPercentualFixo, oficial, daLei }: SeletivoCobrado): CampoDoSeletivo["ajuda"] {
  if (semPercentualFixo) {
    const texto = semPercentualFixo.texto + " Informe o percentual deste veículo.";
    return { texto, fonte: semPercentualFixo.fonte };
  }
  if (oficial) return { texto: "Alíquota da base oficial. Altere só para testar outro valor." };
  if (daLei) return { texto: daLei.fonte.titulo + ". Altere só para testar outro valor.", fonte: daLei.fonte };
  return { texto: "A base oficial ainda não traz essa alíquota. Informe a que quer testar." };
}

function variantesDoCampo({ venda }: Cena, cobrado: SeletivoCobrado): CampoDoSeletivo["variantes"] {
  const { variantes, variante, daLei } = cobrado;
  if (!venda.completo || !variantes.length) return null;
  const geral = { valor: "", rotulo: "Regra geral (" + percentualBr(daLei!.adValorem) + ")" };
  const especificas = variantes.map(({ condicao, adValorem }, posicao) => ({
    valor: String(posicao + 1),
    rotulo: condicao + " (" + percentualBr(adValorem) + ")",
  }));
  return { opcoes: [geral, ...especificas], escolhida: variante ? venda.variante : "" };
}

export function campoDoSeletivo(cena: Cena, cobrado: SeletivoCobrado): CampoDoSeletivo {
  const { venda, ano, erros } = cena;
  const taxaPadrao = cobrado.taxaPadrao ? decimalBr(cobrado.taxaPadrao) : "";
  const semPadrao = !cobrado.taxaPadrao && !cobrado.adRemPadrao;
  return {
    variantes: variantesDoCampo(cena, cobrado),
    mostraTaxa: venda.completo || semPadrao || venda.taxaSeletivo[ano] !== undefined,
    taxa: venda.taxaSeletivo[ano] || taxaPadrao,
    taxaPadrao,
    podeVoltar: cobrado.outraAliquota && cobrado.taxaPadrao !== "",
    ajuda: ajudaDoCampo(cobrado),
    macos: {
      visivel: cobrado.porMaco && (!venda.completo || erros.has("macos")),
      valor: venda.opcionais.macos ?? "1",
    },
  };
}
