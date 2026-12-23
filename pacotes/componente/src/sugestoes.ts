import type { Popular, Tipo } from "./motor.js";
import { nomearCodigo } from "./numeros.js";
import { comMaiuscula, limparDescricao, normalizar } from "./textos.js";

export interface Sugestao {
  nome: string;
  caminho: string;
  tipo: Tipo;
  codigo: string;
  cClassTrib?: string;
  opcoes?: Popular["opcoes"];
  descricaoOficial?: string;
}

export interface Achado {
  codigo: string;
  descricao: string;
  caminho: string[];
}

const NO_COMECO_DO_NOME = 0;
const NO_PRIMEIRO_TRECHO = 1;
const NOS_ANCESTRAIS = 2;
const EM_OUTRO_LUGAR = 3;
const NO_MEIO_DA_PALAVRA = 4;

const NOME_EXATO = 0;
const TERMO_EXATO = 1;
const PRIMEIRA_PALAVRA_DO_NOME = 2;
const COMECO_DO_NOME = 3;
const OUTRA_PALAVRA = 4;

interface Classificado {
  posicao: number;
  niveis: number;
  sugestao: Sugestao;
}

const EXEMPLOS_POR_ROTULO: Record<string, string> = {
  Tilápia: "o peixe inteiro da peixaria.",
  "Pão de forma integral": "o fatiado, vendido no pacote.",
  "Ovo de codorna": "a bandeja da feira ou do mercado.",
  "Carne de codorna": "a ave abatida, inteira ou em cortes.",
  "Cerveja com álcool": "lata de pilsen, chope ou long neck.",
  "Cerveja sem álcool": "a garrafa com 0,0% no rótulo.",
};

export function exemploDaVenda(rotulo: string): string {
  const exemplo = EXEMPLOS_POR_ROTULO[rotulo];
  return exemplo ? "Ex.: " + exemplo : "";
}

const chaveDeBusca = (texto: string): string =>
  normalizar(texto)
    .replace(/[-\s]+/g, " ")
    .replace(/[oa]es\b/g, "ao")
    .replace(/([a-z]{3})s\b/g, "$1");

interface Casado {
  nome: string;
  nota: number;
}

const contem = (texto: string, consulta: string): boolean => (" " + texto).includes(" " + consulta);

function notaDoNome(nome: string, consulta: string): number {
  if (nome === consulta) return NOME_EXATO;
  if (nome.startsWith(consulta + " ")) return PRIMEIRA_PALAVRA_DO_NOME;
  return nome.startsWith(consulta) ? COMECO_DO_NOME : OUTRA_PALAVRA;
}

/** O nome mostrado é sempre um que contém o que a pessoa digitou. */
function casar({ nome, termos }: Popular, consulta: string): Casado | null {
  const exato = termos.find((termo) => chaveDeBusca(termo) === consulta);
  if (contem(chaveDeBusca(nome), consulta)) {
    const nota = notaDoNome(chaveDeBusca(nome), consulta);
    return { nome, nota: exato ? Math.min(nota, TERMO_EXATO) : nota };
  }
  const termo = exato ?? termos.find((candidato) => contem(chaveDeBusca(candidato), consulta));
  return termo ? { nome: comMaiuscula(termo), nota: exato ? TERMO_EXATO : OUTRA_PALAVRA } : null;
}

function doPopular({ nome: grupo, tipo, codigo = "", cClassTrib, opcoes }: Popular, nome: string): Sugestao {
  const trilha = nome === grupo ? "Tem mais de um tipo" : grupo;
  return {
    nome,
    caminho: opcoes ? trilha : "",
    tipo: tipo as Tipo,
    codigo,
    ...(cClassTrib ? { cClassTrib } : {}),
    ...(opcoes ? { opcoes } : {}),
  };
}

export function populares(lista: Popular[], consulta: string): Sugestao[] {
  const procurado = chaveDeBusca(consulta);
  if (procurado.length < 2) return [];
  return lista
    .flatMap((popular) => {
      const casado = casar(popular, procurado);
      return casado ? [{ popular, casado }] : [];
    })
    .sort((a, b) => a.casado.nota - b.casado.nota)
    .map(({ popular, casado }) => doPopular(popular, casado.nome));
}

export const ehCodigo = (consulta: string): boolean => /^[\d.\s]+$/.test(consulta);

/** Na tabela oficial, o nome continua sendo o que a pessoa digitou; a descrição escolhida vai ao lado do código. */
export function daTabelaOficial(sugestao: Sugestao, consulta: string): Sugestao {
  const { tipo, codigo, caminho } = sugestao;
  const descricaoOficial = sugestao.nome + (caminho && ", em " + caminho);
  const nome = ehCodigo(consulta) ? nomearCodigo(tipo, codigo) : comMaiuscula(consulta.trim());
  return { ...sugestao, nome, descricaoOficial };
}

const SO_OUTROS = /^(outr[oa]s?|demais)$/i;

const palavras = (texto: string): string => " " + normalizar(texto).replace(/[^\p{L}\p{N}]+/gu, " ");
const primeiroTrecho = (texto: string): string => palavras(texto.split(/[;,(]/)[0]!);
const contemTodos = (texto: string, termos: string[]): boolean => termos.every((termo) => texto.includes(" " + termo));

function posicaoDosTermos(folha: string, ancestrais: string[], termos: string[]): number {
  const nome = primeiroTrecho(folha);
  if (contemTodos(nome, termos)) {
    return termos.some((termo) => nome.startsWith(" " + termo)) ? NO_COMECO_DO_NOME : NO_PRIMEIRO_TRECHO;
  }
  if (contemTodos(nome + ancestrais.map(primeiroTrecho).join(""), termos)) return NOS_ANCESTRAIS;
  return contemTodos(palavras([...ancestrais, folha].join(" ")), termos) ? EM_OUTRO_LUGAR : NO_MEIO_DA_PALAVRA;
}

function doAchado(achado: Achado, tipo: Tipo, termos: string[]): Classificado {
  const caminho = achado.caminho.map(limparDescricao);
  const folha = caminho[caminho.length - 1] ?? limparDescricao(achado.descricao);
  const pai = caminho
    .slice(0, -1)
    .reverse()
    .find((trecho) => !SO_OUTROS.test(trecho));
  const posicao = posicaoDosTermos(folha, caminho.slice(0, -1), termos);
  const nome = /^(outr[oa]s?|demais)\b/i.test(folha) && pai ? folha + " (" + pai + ")" : folha;
  const trilha = caminho.slice(0, -1).slice(-2).join(" > ");
  const sugestao = { nome, caminho: trilha, tipo, codigo: achado.codigo };
  return { posicao, niveis: caminho.length, sugestao };
}

export function doCatalogo(
  achados: { ncm: Achado[]; nbs: Achado[] },
  consulta: string,
  temPopular: boolean,
): Sugestao[] {
  const termos = palavras(consulta).trim().split(" ");
  const classificados = (["ncm", "nbs"] as const)
    .flatMap((tipo) => achados[tipo].map((achado) => doAchado(achado, tipo, termos)))
    .sort((a, b) => a.posicao - b.posicao || a.niveis - b.niveis);
  const temNomeado = temPopular || classificados.some(({ posicao }) => posicao <= NOS_ANCESTRAIS);
  const limite = temNomeado ? NOS_ANCESTRAIS : EM_OUTRO_LUGAR;
  return classificados.filter(({ posicao }) => ehCodigo(consulta) || posicao <= limite).map(({ sugestao }) => sugestao);
}

export function juntar(nossos: Sugestao[], outros: Sugestao[]): Sugestao[] {
  const vistos = new Set(nossos.map((sugestao) => sugestao.codigo).filter(Boolean));
  return [...nossos, ...outros.filter((sugestao) => !vistos.has(sugestao.codigo))];
}
