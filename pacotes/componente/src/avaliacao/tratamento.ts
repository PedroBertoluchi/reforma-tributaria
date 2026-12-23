import { emDuvidaDaSubstancia, type Item } from "../estado.js";
import { INICIO_DA_CBS } from "../datas.js";
import { aliquotaDoSeletivo, CLASSIFICACAO_COMUM, type Contexto, type Motor, type Tipo } from "../motor.js";
import { UF_PADRAO, type Cena } from "./cena.js";

export interface Candidato {
  cClassTrib: string;
  prefixo: string;
}

export interface Nome {
  condicional: boolean;
  direto?: string[];
}

export type Escolha =
  { tipo: "comum" } | { tipo: "aplicar"; cClassTrib: string } | { tipo: "perguntar"; opcoes: string[] };

export interface Resolucao {
  codigo: string;
  cClassTrib: string;
  perguntar: "rotulos" | "tratamento" | "substancia" | null;
  opcoes: string[];
  ligados: string[];
}

type Opcoes = NonNullable<Item["opcoes"]>;

const CODIGO_INEXISTENTE = "0";
const VALOR_DE_COMPARACAO = "100.00";
const ALIQUOTAS_DE_COMPARACAO = { cbs: "10", ibsEstadual: "10", ibsMunicipal: "10" };

export function escolherTratamento(
  codigo: string,
  candidatos: Candidato[],
  nomes: (cClassTrib: string) => Nome | undefined,
): Escolha {
  const doMaisEspecifico = candidatos
    .filter(({ cClassTrib }) => cClassTrib !== CLASSIFICACAO_COMUM)
    .sort((a, b) => b.prefixo.length - a.prefixo.length);
  const [primeiro, segundo] = doMaisEspecifico;
  if (!primeiro) return { tipo: "comum" };
  if (primeiro.prefixo.length !== segundo?.prefixo.length) {
    const nome = nomes(primeiro.cClassTrib);
    const direto = nome?.direto?.some((prefixo) => codigo.startsWith(prefixo));
    if (nome && (!nome.condicional || direto)) return { tipo: "aplicar", cClassTrib: primeiro.cClassTrib };
  }
  return { tipo: "perguntar", opcoes: doMaisEspecifico.map(({ cClassTrib }) => cClassTrib) };
}

export const cstMonofasico = (motor: Motor, cst: string, data: string): boolean =>
  motor.situacoes(data).some((situacao) => situacao.cst === cst && situacao.gIBSCBSMono);

const contextoDeComparacao = ({ motor, data }: Cena): Contexto => ({
  data,
  uf: UF_PADRAO,
  municipio: motor.municipioPadrao(UF_PADRAO),
});

function ligadosVisiveis({ venda, motor, data }: Cena, tipo: Tipo, codigo: string): Candidato[] {
  return motor
    .ligados(tipo, codigo, data)
    .filter((ligado) => venda.completo || !motor.nomeado(ligado.cClassTrib)?.soCompleto);
}

function assinaturaDaOpcao(cena: Cena, tipo: Tipo, opcao: Opcoes[number]): string {
  const { motor, data } = cena;
  let cClassTrib = opcao.cClassTrib;
  if (!cClassTrib) {
    const ligados = ligadosVisiveis(cena, tipo, opcao.codigo);
    const escolha = escolherTratamento(opcao.codigo, ligados, (candidato) => motor.nomeado(candidato));
    if (escolha.tipo === "perguntar") return "?" + opcao.codigo;
    cClassTrib = escolha.tipo === "aplicar" ? escolha.cClassTrib : CLASSIFICACAO_COMUM;
  }
  const pedido = { tipo, codigo: opcao.codigo, cClassTrib: CLASSIFICACAO_COMUM, valor: VALOR_DE_COMPARACAO };
  if (!motor.pagaSeletivo(contextoDeComparacao(cena), pedido)) return cClassTrib;
  return cClassTrib + JSON.stringify(aliquotaDoSeletivo(opcao.codigo, data) ?? opcao.codigo);
}

const mesmaConta = (cena: Cena, tipo: Tipo, opcoes: Opcoes): boolean =>
  new Set(opcoes.map((opcao) => assinaturaDaOpcao(cena, tipo, opcao))).size === 1;

function queMudamAConta(cena: Cena, tipo: Tipo, codigo: string, candidatos: string[]): string[] {
  const contexto = contextoDeComparacao(cena);
  if (cena.data >= INICIO_DA_CBS) contexto.nominais = ALIQUOTAS_DE_COMPARACAO;
  const totalCom = (cClassTrib: string): string => {
    const pedido = { tipo, codigo, cClassTrib, valor: VALOR_DE_COMPARACAO };
    const resultado = cena.motor.rodar(contexto, [pedido]);
    return resultado.ok ? JSON.stringify(resultado.saida.total) : cClassTrib;
  };
  const comum = totalCom(CLASSIFICACAO_COMUM);
  return candidatos.filter((cClassTrib) => totalCom(cClassTrib) !== comum);
}

function opcaoVendida(cena: Cena, item: Item, opcoes: Opcoes): Opcoes[number] | undefined {
  if (item.opcao !== null && opcoes[item.opcao]) return opcoes[item.opcao];
  const indiferente = !item.tratamento && item.tipo && mesmaConta(cena, item.tipo, opcoes);
  return indiferente ? opcoes[0] : undefined;
}

const semRepetir = (classificacoes: string[]): string[] => [...new Set(classificacoes)];

const semResposta = (codigo: string, perguntar: "rotulos" | "substancia"): Resolucao => ({
  codigo,
  cClassTrib: "",
  perguntar,
  opcoes: [],
  ligados: [],
});

function perguntaDosRotulos(opcoes: Opcoes): Resolucao {
  const codigos = new Set(opcoes.map((opcao) => opcao.codigo));
  return semResposta(codigos.size === 1 ? opcoes[0]!.codigo : "", "rotulos");
}

function resolverCodigo(cena: Cena, item: Item, codigo: string, explicito: string): Resolucao {
  const ligados = item.tipo ? ligadosVisiveis(cena, item.tipo, codigo) : [];
  const admitidos = cena.motor.admitidosPelaLei(codigo);
  const resolucao: Resolucao = {
    codigo,
    cClassTrib: explicito,
    perguntar: null,
    opcoes: [],
    ligados: semRepetir([...ligados.map((ligado) => ligado.cClassTrib), ...admitidos]),
  };
  if (explicito) return resolucao;
  if (admitidos.length && item.tipo) {
    const opcoes = semRepetir([...admitidos, ...queMudamAConta(cena, item.tipo, codigo, resolucao.ligados)]);
    return { ...resolucao, perguntar: "tratamento", opcoes };
  }
  const escolha = escolherTratamento(codigo, ligados, (candidato) => cena.motor.nomeado(candidato));
  if (escolha.tipo === "perguntar" && item.tipo) {
    const opcoes = queMudamAConta(cena, item.tipo, codigo, escolha.opcoes);
    if (opcoes.length) return { ...resolucao, cClassTrib: "", perguntar: "tratamento", opcoes };
  }
  return { ...resolucao, cClassTrib: escolha.tipo === "aplicar" ? escolha.cClassTrib : CLASSIFICACAO_COMUM };
}

const codigoParaOMotor = (codigo: string): string =>
  !codigo || /^\d{8,9}$/.test(codigo) ? codigo : CODIGO_INEXISTENTE;

export function resolverTratamento(cena: Cena, item: Item): Resolucao {
  if (emDuvidaDaSubstancia(cena.venda)) return semResposta(item.codigo, "substancia");
  if (!item.opcoes) return resolverCodigo(cena, item, codigoParaOMotor(item.codigo), item.tratamento);
  const vendida = opcaoVendida(cena, item, item.opcoes);
  if (vendida) return resolverCodigo(cena, item, vendida.codigo, item.tratamento || (vendida.cClassTrib ?? ""));
  if (!item.tratamento) return perguntaDosRotulos(item.opcoes);
  return resolverCodigo(cena, item, item.codigo, item.tratamento);
}
