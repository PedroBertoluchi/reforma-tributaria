import { dataValida } from "./calendario.js";
import { Decimal } from "./decimal.js";
import { ErroDeCalculo } from "./erros.js";
import { ErroDeLeitura, Numero, quantidadeNaChave, repetidos, type Json, type ObjetoJson } from "./json.js";
import { ordinal } from "./ordem.js";

interface CampoBase {
  obrigatorio?: boolean;
}
interface CampoTexto extends CampoBase {
  especie: "texto";
  digitos?: boolean;
  tamanho?: { minimo: number; maximo: number };
  naoEmBranco?: boolean;
  normalizar?: (texto: string) => string | undefined;
}
interface CampoDecimal extends CampoBase {
  especie: "decimal";
  naoNegativo?: boolean;
  casas?: { inteiras: number; decimais: number };
  maximo?: string;
  minimo?: string;
  em?: string;
}
interface CampoInteiro extends CampoBase {
  especie: "inteiro";
  min?: number;
  max?: number;
  positivo?: boolean;
  longo?: boolean;
}
interface CampoData extends CampoBase {
  especie: "data" | "dataHora";
}
interface CampoBooleano extends CampoBase {
  especie: "booleano";
}
interface CampoEnum extends CampoBase {
  especie: "enum";
  tipo: string;
  valores: (string | number)[];
  porPosicao?: boolean;
  mensagem?: (valor: string) => string;
}
interface CampoObjeto extends CampoBase {
  especie: "objeto";
  forma: Forma;
}
interface CampoLista extends CampoBase {
  especie: "lista";
  naoVazia?: boolean;
  maximo?: number;
  excesso?: string;
  forma: Forma;
}
type CampoSimples = CampoTexto | CampoDecimal | CampoInteiro | CampoData | CampoBooleano;

export type Campo = CampoSimples | CampoEnum | CampoObjeto | CampoLista;

export type Forma = { nome: string; campos: Record<string, Campo> };

export type Violacao = { caminho: string; anotacao: string; mensagem: string; valor: unknown };

interface Destino {
  nome: string;
  caminho: string;
  violacoes: Violacao[];
}

type Falhar = (anotacao: string, mensagem: string) => void;

export class ErroDeCampos extends ErroDeCalculo {
  constructor(violacoes: string[]) {
    const lista = violacoes.map((violacao) => `[${violacao}] `).join("");
    super("CamposInvalidos", `Um ou mais campos são inválidos - ${lista}`, 400);
  }
}

const FORMATO_DE_DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z)$/;
const FORMATOS_DE_DATA = {
  data: { aceita: dataValida, formato: "yyyy-MM-dd", exemplo: "2026-01-05" },
  dataHora: {
    aceita: (texto: string): boolean =>
      FORMATO_DE_DATA_HORA.test(texto) && dataValida(texto.slice(0, 10)) && horaExiste(texto),
    formato: "yyyy-MM-dd'T'HH:mm:ssXXX",
    exemplo: "2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z",
  },
};
const INTEIRO = /^[+-]?\d+$/;
const POSICAO_EM_NUMERO = /^(-0|0|[1-9]\d*)$/;
const POSICAO_EM_TEXTO = /^(0|[1-9]\d*)$/;

function horaExiste(dataHora: string): boolean {
  const parte = (inicio: number): number => Number(dataHora.slice(inicio, inicio + 2));
  const zona = dataHora.slice(19);
  const zonaExiste = zona === "Z" || (zona.slice(1) <= "18:00" && Number(zona.slice(4)) < 60);
  return parte(11) < 24 && parte(14) < 60 && parte(17) < 60 && zonaExiste;
}

function textoDe(valorJson: Json): string | undefined {
  if (typeof valorJson === "string") return valorJson;
  if (valorJson instanceof Numero) return valorJson.texto;
  return typeof valorJson === "boolean" ? String(valorJson) : undefined;
}

export function aparado(texto: string): string {
  let inicio = 0;
  let fim = texto.length;
  while (inicio < fim && texto.charCodeAt(inicio) <= 32) inicio++;
  while (fim > inicio && texto.charCodeAt(fim - 1) <= 32) fim--;
  return texto.slice(inicio, fim);
}

const ESPACOS_DO_JAVA = /^[\t-\r\u001c- \u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]*$/;

export const soEspacos = (texto: string): boolean => ESPACOS_DO_JAVA.test(texto);

const incompativel = (tipo: string): ErroDeLeitura => new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\``);

export function paraInteiro(valorJson: Json, tipo: string, bits: number): number {
  let texto: string;
  if (valorJson instanceof Numero) texto = converterDecimal(valorJson.texto).comEscala(0, "baixo").textoPlano();
  else if (typeof valorJson !== "string") throw incompativel(tipo);
  else if (INTEIRO.test(aparado(valorJson))) texto = aparado(valorJson);
  else {
    const recebido = `from String "${valorJson}": not a valid \`${tipo}\` value`;
    throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` ${recebido}`);
  }
  const inteiro = BigInt(texto);
  const limite = 1n << BigInt(bits);
  if (inteiro < -limite || inteiro >= limite) {
    throw new ErroDeLeitura(`Numeric value (${texto}) out of range of \`${tipo}\``);
  }
  return Number(inteiro);
}

function escolherPorCodigo(campo: CampoEnum, mensagem: (valor: string) => string, valorJson: Json): number {
  const codigo = paraInteiro(valorJson, "int", 31);
  if (campo.valores.includes(codigo)) return codigo;
  throw new ErroDeLeitura(mensagem(String(codigo)));
}

function escolher(campo: CampoEnum, valorJson: Json): string | number {
  if (campo.mensagem) return escolherPorCodigo(campo, campo.mensagem, valorJson);
  const cru = textoDe(valorJson);
  const fracionario = valorJson instanceof Numero && /[.eE]/.test(valorJson.texto);
  if (cru === undefined || typeof valorJson === "boolean" || fracionario) throw incompativel(campo.tipo);
  const texto = aparado(cru);
  const formaDePosicao = valorJson instanceof Numero ? POSICAO_EM_NUMERO : POSICAO_EM_TEXTO;
  const porPosicao = campo.porPosicao && formaDePosicao.test(texto);
  const achado = porPosicao ? campo.valores[Number(texto)] : campo.valores.find((valor) => String(valor) === texto);
  if (achado !== undefined) return achado;
  const aceitos = `not one of the values accepted for Enum class: [${campo.valores.join(", ")}]`;
  throw new ErroDeLeitura(`Cannot deserialize value of type \`${campo.tipo}\` from String "${texto}": ${aceitos}`);
}

function converterData(especie: CampoData["especie"], texto: string, nome: string): string {
  const { aceita, formato, exemplo } = FORMATOS_DE_DATA[especie];
  if (aceita(texto)) return texto;
  const esperado = `Formato esperado: '${formato}'. Exemplo de valor: '${exemplo}'`;
  throw new ErroDeLeitura(`Campo '${nome}' [${texto}] inválido. ${esperado}`);
}

function converterBooleano(texto: string): boolean {
  if (texto === "true" || texto === "false") return texto === "true";
  throw incompativel("java.lang.Boolean");
}

function converterDecimal(texto: string): Decimal {
  try {
    return Decimal.de(aparado(texto));
  } catch {
    const recebido = `from String "${texto}": not a valid representation`;
    throw new ErroDeLeitura(`Cannot deserialize value of type \`java.math.BigDecimal\` ${recebido}`);
  }
}

function converterSimples(campo: CampoSimples, valorJson: Json, nome: string): unknown {
  const texto = textoDe(valorJson);
  if (texto === undefined) throw incompativel(campo.especie === "texto" ? "java.lang.String" : campo.especie);
  if (campo.especie === "texto") return campo.normalizar ? campo.normalizar(texto) : texto;
  if (campo.especie === "booleano") return converterBooleano(texto);
  if (campo.especie === "data" || campo.especie === "dataHora") return converterData(campo.especie, texto, nome);
  if (typeof valorJson === "string" && ["", "null"].includes(aparado(valorJson))) return undefined;
  if (campo.especie !== "inteiro") return converterDecimal(texto);
  return paraInteiro(valorJson, campo.longo ? "java.lang.Long" : "java.lang.Integer", campo.longo ? 63 : 31);
}

function converterLista(campo: CampoLista, valorJson: Json, { caminho, violacoes }: Destino): unknown[] {
  if (!Array.isArray(valorJson)) throw incompativel("java.util.ArrayList");
  return valorJson.map((item, i) =>
    item === null ? undefined : converterObjeto(campo.forma, item, violacoes, `${caminho}[${i}]`),
  );
}

function converterCampo(campo: Campo, valorJson: Json, destino: Destino): unknown {
  if (valorJson === null) return undefined;
  switch (campo.especie) {
    case "objeto":
      return converterObjeto(campo.forma, valorJson, destino.violacoes, destino.caminho);
    case "lista":
      return converterLista(campo, valorJson, destino);
    case "enum":
      return escolher(campo, valorJson);
    default:
      return converterSimples(campo, valorJson, destino.nome);
  }
}

function validarTexto({ digitos, tamanho }: CampoTexto, texto: string, falhar: Falhar): void {
  if (digitos && !/^\d+$/.test(texto)) falhar("Pattern", "Informar somente dígitos");
  if (tamanho && (texto.length < tamanho.minimo || texto.length > tamanho.maximo)) {
    falhar("Size", `tamanho deve ser entre ${tamanho.minimo} e ${tamanho.maximo}`);
  }
}

function validarDecimal({ naoNegativo, casas, maximo, minimo }: CampoDecimal, valor: Decimal, falhar: Falhar): void {
  if (naoNegativo && valor.sinal() < 0) falhar("PositiveOrZero", "deve ser maior ou igual a 0");
  if (casas) {
    const { inteiras, decimais } = casas;
    if (valor.inteiros() > inteiras || Math.max(valor.escala, 0) > decimais) {
      falhar("Digits", `valor númerico fora do limite (<${inteiras} dígito>.<${decimais} dígitos> esperar)`);
    }
  }
  if (maximo && valor.comparar(Decimal.de(maximo)) > 0) falhar("DecimalMax", `deve ser menor que ou igual a ${maximo}`);
  if (minimo && valor.comparar(Decimal.de(minimo)) < 0) falhar("DecimalMin", `deve ser maior que ou igual a ${minimo}`);
}

function validarInteiro({ min, max, positivo }: CampoInteiro, inteiro: number, falhar: Falhar): void {
  if (min !== undefined && inteiro < min) falhar("Min", `deve ser maior que ou igual à ${min}`);
  if (max !== undefined && inteiro > max) falhar("Max", `deve ser menor que ou igual à ${max}`);
  if (positivo && inteiro <= 0) falhar("Positive", "deve ser maior que 0");
}

function validar(campo: Campo, valor: unknown, falhar: Falhar): void {
  if (campo.especie === "texto" && campo.naoEmBranco && soEspacos((valor as string | undefined) ?? "")) {
    falhar("NotBlank", "não deve estar em branco");
  } else if (valor === undefined) {
    if (campo.especie === "lista" && campo.naoVazia) falhar("NotEmpty", "não deve estar vazio");
    else if (campo.obrigatorio) falhar("NotNull", "não deve ser nulo");
  } else if (campo.especie === "texto") validarTexto(campo, valor as string, falhar);
  else if (campo.especie === "decimal") validarDecimal(campo, valor as Decimal, falhar);
  else if (campo.especie === "inteiro") validarInteiro(campo, valor as number, falhar);
  else if (campo.especie === "lista" && campo.naoVazia && (valor as unknown[]).length === 0) {
    falhar("NotEmpty", "não deve estar vazio");
  }
}

function exigirObjeto(nomeDaForma: string, valorJson: Json): ObjetoJson {
  if (typeof valorJson === "string") {
    const falha = `Cannot construct instance of \`${nomeDaForma}\` (although at least one Creator exists)`;
    const motivo = `no String-argument constructor/factory method to deserialize from String value ('${valorJson}')`;
    throw new ErroDeLeitura(`${falha}: ${motivo}`);
  }
  if (Array.isArray(valorJson)) {
    const origem = "Array value (token `JsonToken.START_ARRAY`)";
    throw new ErroDeLeitura(`Cannot deserialize value of type \`${nomeDaForma}\` from ${origem}`);
  }
  if (typeof valorJson !== "object" || valorJson === null || valorJson instanceof Numero) {
    throw new ErroDeLeitura(`Cannot deserialize value of type \`${nomeDaForma}\` from Number value`);
  }
  return valorJson;
}

function conferirLimitesDeLista(forma: Forma, objeto: ObjetoJson): void {
  for (const [nome, campo] of Object.entries(forma.campos)) {
    if (campo.especie !== "lista" || campo.maximo === undefined) continue;
    if (quantidadeNaChave(objeto, nome) > campo.maximo) {
      throw new ErroDeLeitura(campo.excesso ?? "Quantidade de itens acima do limite");
    }
  }
}

function conferirRepetidos(forma: Forma, objeto: ObjetoJson): void {
  for (const [nome, anterior] of repetidos.get(objeto) ?? []) {
    if (!Object.hasOwn(forma.campos, nome)) continue;
    converterCampo(forma.campos[nome]!, anterior, { nome, caminho: nome, violacoes: [] });
  }
}

function validarCampos(forma: Forma, saida: Record<string, unknown>, violacoes: Violacao[], caminho: string): void {
  for (const [nome, campo] of Object.entries(forma.campos)) {
    const grupo = campo.especie === "decimal" ? campo.em : undefined;
    const local = [caminho, grupo, nome].filter(Boolean).join(".");
    const valor = saida[nome];
    validar(campo, valor, (anotacao, mensagem) => violacoes.push({ caminho: local, anotacao, mensagem, valor }));
  }
}

function converterObjeto(
  forma: Forma,
  valorJson: Json,
  violacoes: Violacao[],
  caminho: string,
): Record<string, unknown> {
  const objeto = exigirObjeto(forma.nome, valorJson);
  conferirLimitesDeLista(forma, objeto);
  const saida: Record<string, unknown> = {};
  for (const [nome, valor] of Object.entries(objeto)) {
    if (!Object.hasOwn(forma.campos, nome)) continue;
    const destino = { nome, caminho: caminho ? `${caminho}.${nome}` : nome, violacoes };
    saida[nome] = converterCampo(forma.campos[nome]!, valor, destino);
  }
  conferirRepetidos(forma, objeto);
  validarCampos(forma, saida, violacoes, caminho);
  return saida;
}

export function conferir<T>(forma: Forma, corpo: Json): { valor: T; violacoes: Violacao[] } {
  const violacoes: Violacao[] = [];
  const valor = converterObjeto(forma, corpo, violacoes, "");
  return { valor: valor as T, violacoes };
}

const porCaminhoEMensagem = (primeira: Violacao, segunda: Violacao): number =>
  ordinal(primeira.caminho, segunda.caminho) || ordinal(primeira.mensagem, segunda.mensagem);

export function receber<T>(forma: Forma, corpo: Json): T {
  const { valor, violacoes } = conferir<T>(forma, corpo);
  if (violacoes.length) {
    violacoes.sort(porCaminhoEMensagem);
    throw new ErroDeCampos(violacoes.map((violacao) => `${violacao.caminho}: ${violacao.mensagem}`));
  }
  return valor;
}
