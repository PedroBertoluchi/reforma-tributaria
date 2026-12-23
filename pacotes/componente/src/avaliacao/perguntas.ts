import type { Item } from "../estado.js";
import { CLASSIFICACAO_COMUM, POPULARES, type Motor } from "../motor.js";
import { exemploDaVenda } from "../sugestoes.js";
import type { Cena } from "./cena.js";
import type { Resolucao } from "./tratamento.js";

const VENDA_COMUM_SEM_REDUCAO = "Venda comum, sem redução";
const PAGA_A_ALIQUOTA_CHEIA = "Paga a alíquota cheia";
const QUAL_PRODUTO = "Qual deles você vende?";
const QUAL_CASO = "Qual é o seu caso?";
const NENHUM_DOS_ACIMA = [
  "Não é esse o caso",
  "Nenhum dos dois acima",
  "Nenhum dos três acima",
  "Nenhum dos quatro acima",
];
const CLASSIFICACAO_DO_REMEDIO_COMUM = "200032";
const REMEDIO_COMUM = "Remédio comum de farmácia ou manipulado";
const REMEDIO_PRONTO = "Remédio pronto, de farmácia ou manipulado";
const SUBSTANCIA_PURA = "Substância pura, para indústria ou laboratório";

export interface Alternativa {
  principal: string;
  apoio: string;
}

export interface AlternativaDeRotulo extends Alternativa {
  posicao: number;
}

export interface AlternativaDeTratamento extends Alternativa {
  cClassTrib: string;
  marcada: boolean;
}

export interface Regra {
  artigo: string;
  link: string;
}

export type Faixa =
  | { tipo: "comoEVendido"; titulo: string; opcoes: AlternativaDeRotulo[]; regras: Regra[] }
  | { tipo: "qualTratamento"; titulo: string; opcoes: AlternativaDeTratamento[]; regras: Regra[] }
  | { tipo: "substancia"; titulo: string; remedio: Alternativa; pura: Alternativa }
  | {
      tipo: "aplicado";
      completo: boolean;
      descricao: string;
      trocando: boolean;
      trocas: AlternativaDeTratamento[];
      podeRefazer: boolean;
    };

interface Efeito {
  efeito: string;
  categoria: string;
}

const maiuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
const minuscula = (texto: string): string => texto.charAt(0).toLowerCase() + texto.slice(1);

function efeitoDoTratamento(motor: Motor, cClassTrib: string, data: string): Efeito {
  const cheia = { efeito: PAGA_A_ALIQUOTA_CHEIA, categoria: "" };
  if (cClassTrib === CLASSIFICACAO_COMUM) return cheia;
  const nome = motor.nomeDoTratamento(cClassTrib, data);
  const virgula = motor.nomeado(cClassTrib) ? nome.lastIndexOf(", ") : -1;
  if (virgula < 0) return { efeito: "", categoria: nome };
  const final = nome.slice(virgula + 2);
  if (final === "sem redução") return cheia;
  const percentual = /^(\d+%) de redução$/.exec(final)?.[1];
  const efeito = percentual ? "Redução de " + percentual : maiuscula(final);
  return { efeito, categoria: nome.slice(0, virgula) };
}

function oQueSeAplica(motor: Motor, cClassTrib: string, data: string): string {
  const { efeito, categoria } = efeitoDoTratamento(motor, cClassTrib, data);
  if (!efeito) return categoria;
  return categoria ? efeito + ": " + minuscula(categoria) : efeito;
}

const rotuloDoCaso = (rotulo: string, cClassTrib: string | undefined): string =>
  cClassTrib === CLASSIFICACAO_DO_REMEDIO_COMUM ? REMEDIO_COMUM : rotulo;

const comRemedioComumNaFrente = <Caso extends Alternativa>(casos: Caso[]): Caso[] =>
  casos.sort((a, b) => Number(b.principal === REMEDIO_COMUM) - Number(a.principal === REMEDIO_COMUM));

const nenhumDosAcima = (outras: number): Alternativa => ({
  principal: NENHUM_DOS_ACIMA[outras - 1] ?? VENDA_COMUM_SEM_REDUCAO,
  apoio: PAGA_A_ALIQUOTA_CHEIA,
});

const oNomeJaDiz = ({ nome, tratamento }: Item): boolean =>
  POPULARES.some((popular) => popular.nome === nome && popular.cClassTrib === tratamento);

export function respostaEscolhida(motor: Motor, item: Item): string {
  if (item.substancia === "confirmada") return SUBSTANCIA_PURA;
  if (item.tratamento) return oNomeJaDiz(item) ? "" : motor.condicao(item.tratamento, item.codigo);
  const resposta = item.opcao === null ? undefined : item.opcoes?.[item.opcao];
  if (!resposta?.cClassTrib || resposta.cClassTrib === CLASSIFICACAO_COMUM) return "";
  return rotuloDoCaso(resposta.rotulo, resposta.cClassTrib);
}

function regrasDe(motor: Motor, classificacoes: (string | undefined)[]): Regra[] {
  const porLink = new Map<string, Regra>();
  for (const cClassTrib of classificacoes) {
    const beneficio = cClassTrib && cClassTrib !== CLASSIFICACAO_COMUM;
    const regra = beneficio ? motor.nomeado(cClassTrib)?.base : null;
    if (regra && !porLink.has(regra.link)) porLink.set(regra.link, regra);
  }
  return [...porLink.values()];
}

function comoEVendido({ motor, data }: Cena, item: Item): Faixa {
  const outras = item.opcoes!.filter((opcao) => opcao.cClassTrib !== CLASSIFICACAO_COMUM).length;
  const casos = item.opcoes!.map(({ rotulo, cClassTrib }, posicao) => {
    if (cClassTrib === CLASSIFICACAO_COMUM) return { posicao, ...nenhumDosAcima(outras) };
    const apoio = cClassTrib ? efeitoDoTratamento(motor, cClassTrib, data).efeito : exemploDaVenda(rotulo);
    return { posicao, principal: rotuloDoCaso(rotulo, cClassTrib), apoio };
  });
  const titulo = item.opcoes!.some((opcao) => !opcao.cClassTrib) ? QUAL_PRODUTO : QUAL_CASO;
  const regras = regrasDe(
    motor,
    item.opcoes!.map(({ cClassTrib }) => cClassTrib),
  );
  return { tipo: "comoEVendido", titulo, opcoes: comRemedioComumNaFrente(casos), regras };
}

function doTratamento(
  { motor, data }: Cena,
  { codigo }: Resolucao,
  cClassTrib: string,
  marcada: boolean,
): AlternativaDeTratamento {
  const pergunta = rotuloDoCaso(motor.condicao(cClassTrib, codigo), cClassTrib);
  const principal = pergunta || motor.nomeDoTratamento(cClassTrib, data);
  const apoio = pergunta ? efeitoDoTratamento(motor, cClassTrib, data).efeito : "";
  return { cClassTrib, principal, apoio, marcada };
}

function qualTratamento(cena: Cena, resolucao: Resolucao): Faixa {
  const casos = resolucao.opcoes.map((cClassTrib) => doTratamento(cena, resolucao, cClassTrib, false));
  const comum = { cClassTrib: CLASSIFICACAO_COMUM, marcada: false, ...nenhumDosAcima(casos.length) };
  const opcoes = [...comRemedioComumNaFrente(casos), comum];
  return { tipo: "qualTratamento", titulo: QUAL_CASO, opcoes, regras: regrasDe(cena.motor, resolucao.opcoes) };
}

function trocas(cena: Cena, item: Item, resolucao: Resolucao): AlternativaDeTratamento[] {
  const dasOpcoes = (item.opcoes ?? []).flatMap((opcao) =>
    opcao.cClassTrib && opcao.codigo === resolucao.codigo ? [opcao.cClassTrib] : [],
  );
  const possiveis = new Set([...resolucao.ligados, ...dasOpcoes, CLASSIFICACAO_COMUM]);
  const casos = [...possiveis].map((cClassTrib) =>
    doTratamento(cena, resolucao, cClassTrib, cClassTrib === resolucao.cClassTrib),
  );
  return comRemedioComumNaFrente(casos);
}

const perguntaDaSubstancia = (item: Item): Faixa => ({
  tipo: "substancia",
  titulo: item.nome + ": remédio ou matéria-prima?",
  remedio: { principal: REMEDIO_PRONTO, apoio: "" },
  pura: { principal: SUBSTANCIA_PURA, apoio: "" },
});

function tratamentoNaTela({ venda, motor, data }: Cena, cClassTrib: string): string {
  if (!venda.completo) return oQueSeAplica(motor, cClassTrib, data);
  return cClassTrib === CLASSIFICACAO_COMUM ? VENDA_COMUM_SEM_REDUCAO : motor.nomeDoTratamento(cClassTrib, data);
}

export function faixaDoTratamento(cena: Cena, item: Item, resolucao: Resolucao): Faixa {
  if (resolucao.perguntar === "substancia") return perguntaDaSubstancia(item);
  if (resolucao.perguntar === "rotulos") return comoEVendido(cena, item);
  if (resolucao.perguntar === "tratamento") return qualTratamento(cena, resolucao);
  const { trocando, completo } = cena.venda;
  return {
    tipo: "aplicado",
    completo,
    descricao: tratamentoNaTela(cena, resolucao.cClassTrib),
    trocando,
    trocas: trocando ? trocas(cena, item, resolucao) : [],
    podeRefazer: Boolean(item.opcoes) || (!completo && item.substancia === "confirmada"),
  };
}
