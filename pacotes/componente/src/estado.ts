import {
  CLASSIFICACAO_COMUM,
  COBRANCA,
  exemplos,
  POPULARES,
  type Nominais,
  type Pedido,
  type Popular,
  type Tipo,
} from "./motor.js";
import { dataCalculavel, dataValida, PRIMEIRO_ANO_DA_CBS } from "./datas.js";
import { formatarCodigo, lerTaxa, lerValor, mascararValor, type ValorDigitado } from "./numeros.js";
import { populares, type Sugestao } from "./sugestoes.js";
import { comMaiuscula } from "./textos.js";
import type { EstadoCalculadora } from "./tipos-publicos.js";

export type Periodo = "cobranca" | "hoje" | "outra";

export interface Item {
  nome: string;
  tipo: Tipo | null;
  codigo: string;
  descricaoOficial?: string;
  opcoes?: Sugestao["opcoes"];
  opcao: number | null;
  tratamento: string;
  substancia?: "emDuvida" | "confirmada";
}

export type Opcional =
  | "hora"
  | "compra"
  | "cst"
  | "classe"
  | "quantidade"
  | "unidade"
  | "regular"
  | "seletivoClasse"
  | "seletivoBase"
  | "seletivoQuantidade"
  | "seletivoInformado"
  | "seletivoAdRem"
  | "macos";

export interface Ajustes {
  taxas: Record<number, string>;
  variante: string;
  macos: string;
  quantidade: string;
  informado: string;
  adRem: string;
  classe: string;
  base: string;
}

export interface Guardado {
  nome: string;
  pedido: Pedido;
  ajustes: Ajustes;
}

export interface Venda {
  item: Item | null;
  valor: ValorDigitado;
  periodo: Periodo;
  dataOutra: string;
  uf: string;
  municipio: string;
  informarLocal: boolean;
  trocando: boolean;
  nominais: Record<number, Partial<Nominais>>;
  taxaSeletivo: Record<number, string>;
  variante: string;
  opcionais: Partial<Record<Opcional, string>>;
  filtro: string;
  completo: boolean;
  guardados: Guardado[];
  removido: { guardado: Guardado; posicao: number } | null;
}

export interface Exemplo {
  nome: string;
  tipo: string;
  codigo: string;
  cClassTrib: string;
  valor: string;
}

export interface Resolvido {
  codigo: string;
  tratamento: string;
  quantidade: string;
}

const VENDA_COMUM = "Venda comum";
const REMEDIO = "Remédio";
const CAPITULO_DOS_PRODUTOS_QUIMICOS = "29";

export type PertenceAUf = (uf: string, municipio: string) => boolean;

export const EXEMPLOS = exemplos as Exemplo[];
export const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");

const OPCIONAIS_FORA_DO_LINK: Opcional[] = [
  "hora",
  "compra",
  "unidade",
  "regular",
  "seletivoClasse",
  "seletivoBase",
  "seletivoInformado",
  "seletivoAdRem",
];

export const novaVenda = (): Venda => ({
  item: null,
  valor: { texto: "", virgulaDePonto: false },
  periodo: "cobranca",
  dataOutra: "",
  uf: "",
  municipio: "",
  informarLocal: false,
  trocando: false,
  nominais: {},
  taxaSeletivo: {},
  variante: "",
  opcionais: {},
  filtro: "",
  completo: false,
  guardados: [],
  removido: null,
});

export function dataDaVenda(venda: Venda, hoje: string): string {
  if (venda.periodo === "cobranca") return COBRANCA.inicio;
  return venda.periodo === "hoje" ? hoje : venda.dataOutra;
}

export function anoDaVenda(venda: Venda, hoje: string): number {
  const data = dataDaVenda(venda, hoje);
  return dataCalculavel(data) ? Number(data.slice(0, 4)) : PRIMEIRO_ANO_DA_CBS;
}

export function limparItem(venda: Venda): void {
  venda.item = null;
  venda.trocando = false;
  venda.taxaSeletivo = {};
  venda.variante = "";
  venda.opcionais = { hora: venda.opcionais.hora ?? "", compra: venda.opcionais.compra ?? "" };
}

function limparValor(venda: Venda): void {
  venda.valor = { texto: "", virgulaDePonto: false };
}

const itemSemCodigo = (tratamento: string): Item => ({
  nome: VENDA_COMUM,
  tipo: null,
  codigo: "",
  opcao: null,
  tratamento,
});

const nomesNoCodigo = ({ nome, termos, opcoes = [] }: Popular, codigo: string): string[] => [
  nome,
  ...termos.map(comMaiuscula),
  ...opcoes.filter((opcao) => opcao.codigo === codigo && !opcao.cClassTrib).map(({ rotulo }) => rotulo),
];

/** O mesmo código serve a produtos diferentes: só o nome diz qual deles é. */
function popularDoCodigo(codigo: string, nome: string): Popular | undefined {
  return POPULARES.find(
    (popular) =>
      (popular.codigo === codigo || popular.opcoes?.some((opcao) => opcao.codigo === codigo)) &&
      nomesNoCodigo(popular, codigo).includes(nome),
  );
}

/** O nome que vai para o campo: o da resposta quando ela diz qual é o produto. */
export function nomeDaVenda({ nome, opcoes, opcao }: Item): string {
  const resposta = opcao === null ? undefined : opcoes?.[opcao];
  return resposta && !resposta.cClassTrib ? resposta.rotulo : nome;
}

export function usarCodigo(venda: Venda, bruto: string, tratamento: string, produto = ""): void {
  const codigo = bruto.replace(/[.\s]/g, "");
  limparItem(venda);
  if (!codigo) {
    if (tratamento) venda.item = itemSemCodigo(tratamento);
    return;
  }
  const tipo: Tipo = codigo.length === 9 ? "nbs" : "ncm";
  const popular = popularDoCodigo(codigo, produto);
  const exemplo = EXEMPLOS.find((candidato) => candidato.codigo === codigo);
  const nomeDoCodigo = exemplo?.nome ?? tipo.toUpperCase() + " " + formatarCodigo(tipo, codigo);
  const opcoes = popular?.opcoes?.filter((opcao) => opcao.codigo === codigo) ?? [];
  venda.item = {
    nome: popular ? produto : nomeDoCodigo,
    tipo,
    codigo,
    opcao: null,
    tratamento,
    ...(opcoes.length > 1 ? { opcoes } : {}),
  };
}

export function usarExemplo(venda: Venda, exemplo: Exemplo): void {
  limparItem(venda);
  const { nome, codigo, cClassTrib } = exemplo;
  venda.item = { nome, tipo: exemplo.tipo as Tipo, codigo, opcao: null, tratamento: cClassTrib };
  usarValor(venda, exemplo.valor);
}

export function usarSugestao(venda: Venda, sugestao: Sugestao, codigoDigitado = false): void {
  limparItem(venda);
  const { nome, tipo, codigo, cClassTrib: tratamento = "", opcoes, descricaoOficial = "" } = sugestao;
  venda.item = { nome, tipo, codigo, descricaoOficial, opcao: null, tratamento, ...(opcoes ? { opcoes } : {}) };
  const substancia = !opcoes && tipo === "ncm" && codigo.startsWith(CAPITULO_DOS_PRODUTOS_QUIMICOS);
  if (substancia && !codigoDigitado) venda.item.substancia = "emDuvida";
}

export function usarRemedio(venda: Venda): void {
  usarSugestao(venda, populares(POPULARES, REMEDIO)[0]!);
}

export function confirmarSubstancia(venda: Venda): void {
  if (venda.item) venda.item.substancia = "confirmada";
}

export const emDuvidaDaSubstancia = (venda: Venda): boolean => !venda.completo && venda.item?.substancia === "emDuvida";

export function usarVendaComum(venda: Venda): void {
  limparItem(venda);
  venda.item = itemSemCodigo(CLASSIFICACAO_COMUM);
}

export function escolherOpcao(venda: Venda, posicao: number): void {
  if (venda.item) venda.item.opcao = posicao;
}

export function fixarTratamento(venda: Venda, cClassTrib: string): void {
  venda.item ??= itemSemCodigo("");
  venda.item.tratamento = cClassTrib;
  venda.opcionais.classe = cClassTrib;
  venda.trocando = false;
}

export function refazerEscolha(venda: Venda): void {
  if (venda.item) Object.assign(venda.item, { opcao: null, tratamento: "" });
  if (venda.item?.substancia) venda.item.substancia = "emDuvida";
  venda.trocando = false;
}

export function filtrarPorCst(venda: Venda, cst: string): void {
  venda.opcionais.cst = cst;
  if (venda.item) venda.item.tratamento = "";
  venda.opcionais.classe = "";
}

export function alternarTroca(venda: Venda): void {
  venda.trocando = !venda.trocando;
}

export function fecharTroca(venda: Venda): void {
  venda.trocando = false;
}

export function mudarOpcional(venda: Venda, opcional: Opcional, valor: string): void {
  venda.opcionais[opcional] = valor;
}

export function usarMacos(venda: Venda, macos: string): void {
  venda.opcionais.macos = macos;
}

export function usarFiltro(venda: Venda, filtro: string): void {
  venda.filtro = filtro;
}

export function usarModo(venda: Venda, completo: boolean): void {
  venda.completo = completo;
}

export function usarValorDigitado(venda: Venda, valor: ValorDigitado): void {
  venda.valor = valor;
}

export function usarValor(venda: Venda, valor: string): void {
  const texto = /^\d{1,13}(\.\d+)?$/.test(valor)
    ? mascararValor(valor.replace(/(\.\d{2})\d+$/, "$1").replace(".", ","))
    : "";
  venda.valor = { texto, virgulaDePonto: false };
}

export function usarDataPadrao(venda: Venda, hoje: string): void {
  venda.periodo = hoje < COBRANCA.inicio ? "cobranca" : "hoje";
  venda.dataOutra = "";
}

export function usarData(venda: Venda, data: string, hoje: string): void {
  if (!dataValida(data)) return;
  const inicioFuturo = data === COBRANCA.inicio && hoje < COBRANCA.inicio;
  const escolhida: Periodo = inicioFuturo ? "cobranca" : "outra";
  venda.periodo = data === hoje ? "hoje" : escolhida;
  venda.dataOutra = data;
}

export function digitarData(venda: Venda, data: string): void {
  venda.dataOutra = data;
}

export function verDesdeACobranca(venda: Venda, hoje: string): void {
  usarData(venda, COBRANCA.inicio, hoje);
}

export function usarPeriodo(venda: Venda, periodo: Periodo, hoje: string): void {
  venda.periodo = periodo;
  if (periodo === "outra" && !venda.dataOutra) venda.dataOutra = hoje < COBRANCA.inicio ? COBRANCA.inicio : hoje;
}

export function usarUf(venda: Venda, uf: string): void {
  venda.uf = uf;
  venda.municipio = "";
}

export function usarMunicipio(venda: Venda, municipio: string): void {
  venda.municipio = municipio;
}

export function informarLocal(venda: Venda): void {
  venda.informarLocal = true;
}

export function voltarAAliquotaOficial(venda: Venda, ano: number): void {
  delete venda.nominais[ano];
}

export function usarAliquota(venda: Venda, ano: number, tributo: keyof Nominais, digitada: string): void {
  const digitadas = (venda.nominais[ano] ??= {});
  if (digitada.trim()) digitadas[tributo] = digitada;
  else delete digitadas[tributo];
}

export function usarTaxa(taxas: Record<number, string>, ano: number, taxa: string): void {
  if (taxa.trim()) taxas[ano] = taxa;
  else delete taxas[ano];
}

export function usarVariante(venda: Venda, variante: string): void {
  venda.variante = variante;
  venda.taxaSeletivo = {};
}

export function guardarItem(venda: Venda, atual: Guardado): void {
  venda.guardados.push(atual);
  venda.removido = null;
  limparItem(venda);
  limparValor(venda);
}

export function removerItem(venda: Venda, posicao: number): void {
  const [guardado] = venda.guardados.splice(posicao, 1);
  if (guardado) venda.removido = { guardado, posicao };
}

export function desfazerRemocao(venda: Venda): number | null {
  if (!venda.removido) return null;
  const { guardado, posicao } = venda.removido;
  venda.guardados.splice(posicao, 0, guardado);
  venda.removido = null;
  return posicao;
}

export function temOpcionaisForaDoLink(venda: Venda): boolean {
  return Boolean(venda.variante) || OPCIONAIS_FORA_DO_LINK.some((opcional) => venda.opcionais[opcional]);
}

export function estadoDaVenda(venda: Venda, resolvido: Resolvido, hoje: string): EstadoCalculadora {
  const ano = anoDaVenda(venda, hoje);
  const digitada = (tributo: keyof Nominais): string => lerTaxa(venda.nominais[ano]?.[tributo] ?? "") ?? "";
  const codigo = resolvido.codigo || (venda.item?.codigo ?? "");
  const produto = venda.item ? nomeDaVenda(venda.item) : "";
  return {
    produto: popularDoCodigo(codigo, produto) ? produto : "",
    codigo: emDuvidaDaSubstancia(venda) ? "" : codigo,
    tratamento: resolvido.tratamento,
    valor: lerValor(venda.valor.texto) ?? "",
    data: dataDaVenda(venda, hoje),
    uf: venda.uf,
    municipio: venda.municipio,
    seletivo: lerTaxa(venda.taxaSeletivo[ano] ?? "") ?? "",
    quantidade: resolvido.quantidade,
    cbs: digitada("cbs"),
    ibsEstadual: digitada("ibsEstadual"),
    ibsMunicipal: digitada("ibsMunicipal"),
  };
}

function aplicarLocal(venda: Venda, estado: Partial<EstadoCalculadora>, pertence: PertenceAUf): void {
  if (typeof estado.uf === "string") usarUf(venda, UFS.includes(estado.uf) ? estado.uf : "");
  if (estado.municipio !== undefined) {
    const municipio = String(estado.municipio);
    if (!municipio || (venda.uf && pertence(venda.uf, municipio))) usarMunicipio(venda, municipio);
  }
  if (venda.uf) venda.informarLocal = true;
}

function aplicarSeletivo(venda: Venda, seletivo: string, hoje: string): void {
  const comVirgula = seletivo.replace(".", ",");
  const valida = /^\d{1,3}(\.\d{1,6})?$/.test(seletivo) && lerTaxa(comVirgula) !== null;
  usarTaxa(venda.taxaSeletivo, anoDaVenda(venda, hoje), valida ? comVirgula : "");
}

function aplicarQuantidade(venda: Venda, quantidade: string | undefined): void {
  if (quantidade === "") {
    delete venda.opcionais.quantidade;
    delete venda.opcionais.macos;
  } else if (typeof quantidade === "string" && /^\d{1,13}(\.\d{1,4})?$/.test(quantidade)) {
    venda.opcionais.quantidade = venda.opcionais.macos = quantidade.replace(".", ",");
  }
}

function aplicarAliquotas(venda: Venda, estado: Partial<EstadoCalculadora>, hoje: string): void {
  for (const tributo of ["cbs", "ibsEstadual", "ibsMunicipal"] as const) {
    const aliquota = estado[tributo];
    if (typeof aliquota !== "string") continue;
    const digitada = lerTaxa(aliquota) === null ? "" : aliquota.replace(".", ",");
    usarAliquota(venda, anoDaVenda(venda, hoje), tributo, digitada);
  }
}

/** Aplica um estado vindo de fora. A data vem primeiro porque o ano dela decide onde entram as alíquotas. */
export function aplicarEstado(
  venda: Venda,
  estado: Partial<EstadoCalculadora>,
  hoje: string,
  pertence: PertenceAUf,
): { trocouItem: boolean } {
  if (typeof estado.data === "string") usarData(venda, estado.data, hoje);
  aplicarLocal(venda, estado, pertence);
  const tratamento = /^\d{6}$/.test(String(estado.tratamento ?? "")) ? String(estado.tratamento) : "";
  const trocouItem = typeof estado.codigo === "string" || Boolean(tratamento && !venda.item);
  if (trocouItem) usarCodigo(venda, estado.codigo ?? "", tratamento, estado.produto);
  else if (tratamento) fixarTratamento(venda, tratamento);
  if (typeof estado.valor === "string") usarValor(venda, estado.valor);
  if (typeof estado.seletivo === "string") aplicarSeletivo(venda, estado.seletivo, hoje);
  aplicarQuantidade(venda, estado.quantidade);
  aplicarAliquotas(venda, estado, hoje);
  return { trocouItem };
}
