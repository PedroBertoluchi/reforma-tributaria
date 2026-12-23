import { Decimal } from "./decimal.js";
import { ErroDeCalculo } from "./erros.js";
import { ErroDeLeitura, Numero, quantidadeNaChave, repetidos, type Json } from "./json.js";

export type Campo =
  | { t: "texto"; obrigatorio?: boolean; digitos?: boolean; tamanho?: [number, number]; emBranco?: boolean; normalizar?: (v: string) => string | undefined }
  | { t: "decimal"; obrigatorio?: boolean; positivo?: boolean; casas?: [number, number]; maximo?: string; minimo?: string; em?: string }
  | { t: "inteiro"; obrigatorio?: boolean; min?: number; max?: number; positivo?: boolean; longo?: boolean }
  | { t: "data" | "dataHora" | "booleano"; obrigatorio?: boolean }
  | { t: "enum"; obrigatorio?: boolean; tipo: string; valores: (string | number)[]; porPosicao?: boolean; mensagem?: (v: string) => string }
  | { t: "objeto"; obrigatorio?: boolean; forma: Forma }
  | { t: "lista"; obrigatorio?: boolean; naoVazia?: boolean; maximo?: number; excesso?: string; forma: Forma };

export type Forma = { nome: string; campos: Record<string, Campo> };

export type Violacao = { caminho: string; anotacao: string; mensagem: string; valor: unknown };

export class ErroDeCampos extends ErroDeCalculo {
  constructor(violacoes: string[]) {
    super("CamposInvalidos", `Um ou mais campos são inválidos - ${violacoes.map((v) => `[${v}] `).join("")}`, 400);
  }
}

const FORMATOS = {
  data: { re: /^\d{4}-\d{2}-\d{2}$/, formato: "yyyy-MM-dd", exemplo: "2026-01-05" },
  dataHora: { re: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z)$/, formato: "yyyy-MM-dd'T'HH:mm:ssXXX", exemplo: "2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z" },
};

export function dataExiste(iso: string): boolean {
  const [a, m, d] = [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))];
  const bissexto = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
  return m >= 1 && m <= 12 && d >= 1 && d <= [31, bissexto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
}

function horaExiste(v: string): boolean {
  const zona = v.slice(19);
  return Number(v.slice(11, 13)) < 24 && Number(v.slice(14, 16)) < 60 && Number(v.slice(17, 19)) < 60 && (zona === "Z" || (Number(zona.slice(1, 3)) <= 18 && Number(zona.slice(4)) < 60));
}

const textoDe = (v: Json): string | undefined =>
  typeof v === "string" ? v : v instanceof Numero ? v.texto : typeof v === "boolean" ? String(v) : undefined;

const incompativel = (tipo: string): ErroDeLeitura => new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\``);

const INTEIRO = /^[+-]?\d+$/;

export function paraInteiro(v: Json, tipo: string, bits: number): number {
  let texto: string;
  if (v instanceof Numero) texto = Decimal.de(v.texto).comEscala(0, "baixo").simples();
  else if (typeof v === "string" && INTEIRO.test(v.trim())) texto = v.trim();
  else if (typeof v === "string") throw new ErroDeLeitura(`Cannot deserialize value of type \`${tipo}\` from String "${v}": not a valid \`${tipo}\` value`);
  else throw incompativel(tipo);
  const n = BigInt(texto);
  const limite = 1n << BigInt(bits);
  if (n < -limite || n >= limite) throw new ErroDeLeitura(`Numeric value (${texto}) out of range of \`${tipo}\``);
  return Number(n);
}

function escolher(campo: Campo & { t: "enum" }, v: Json): string | number {
  if (campo.mensagem) {
    const n = paraInteiro(v, "int", 31);
    if (campo.valores.includes(n)) return n;
    throw new ErroDeLeitura(campo.mensagem(String(n)));
  }
  const cru = textoDe(v);
  if (cru === undefined || typeof v === "boolean" || (v instanceof Numero && /[.eE]/.test(cru))) throw incompativel(campo.tipo);
  const texto = cru.trim();
  const posicao = campo.porPosicao && (v instanceof Numero ? /^(-0|0|[1-9]\d*)$/ : /^(0|[1-9]\d*)$/).test(texto);
  const achado = posicao ? campo.valores[Number(texto)] : campo.valores.find((x) => String(x) === texto);
  if (achado !== undefined) return achado;
  throw new ErroDeLeitura(`Cannot deserialize value of type \`${campo.tipo}\` from String "${texto}": not one of the values accepted for Enum class: [${campo.valores.join(", ")}]`);
}

function converter(campo: Campo, nome: string, v: Json, violacoes: Violacao[], caminho: string): unknown {
  if (v === null || v === undefined) return undefined;
  if (campo.t === "objeto") return converterObjeto(campo.forma, v, violacoes, caminho);
  if (campo.t === "lista") {
    if (!Array.isArray(v)) throw incompativel("java.util.ArrayList");
    return v.map((item, i) => (item === null ? undefined : converterObjeto(campo.forma, item, violacoes, `${caminho}[${i}]`)));
  }
  if (campo.t === "enum") return escolher(campo, v);
  const texto = textoDe(v);
  if (campo.t === "texto") {
    if (texto === undefined) throw incompativel("java.lang.String");
    return campo.normalizar ? campo.normalizar(texto) : texto;
  }
  if (texto === undefined) throw incompativel(campo.t);
  if (campo.t === "booleano") {
    if (texto === "true" || texto === "false") return texto === "true";
    throw incompativel("java.lang.Boolean");
  }
  if (campo.t === "data" || campo.t === "dataHora") {
    const f = FORMATOS[campo.t];
    if (!f.re.test(texto) || !dataExiste(texto) || (campo.t === "dataHora" && !horaExiste(texto))) {
      throw new ErroDeLeitura(`Campo '${nome}' [${texto}] inválido. Formato esperado: '${f.formato}'. Exemplo de valor: '${f.exemplo}'`);
    }
    return texto;
  }
  if (typeof v === "string" && ["", "null"].includes(v.trim())) return undefined;
  if (campo.t === "inteiro") return paraInteiro(v, campo.longo ? "java.lang.Long" : "java.lang.Integer", campo.longo ? 63 : 31);
  try {
    return Decimal.de(texto.trim());
  } catch {
    throw new ErroDeLeitura(`Cannot deserialize value of type \`java.math.BigDecimal\` from String "${texto}": not a valid representation`);
  }
}

function validar(campo: Campo, v: unknown, caminho: string, violacoes: Violacao[]): void {
  const falha = (anotacao: string, mensagem: string): void => void violacoes.push({ caminho, anotacao, mensagem, valor: v });
  if (campo.t === "texto" && campo.emBranco && (v === undefined || (v as string).trim() === "")) return falha("NotBlank", "não deve estar em branco");
  if (v === undefined) {
    if (campo.t === "lista" && campo.naoVazia) falha("NotEmpty", "não deve estar vazio");
    else if (campo.obrigatorio) falha("NotNull", "não deve ser nulo");
    return;
  }
  if (campo.t === "texto") {
    const s = v as string;
    if (campo.digitos && !/^\d+$/.test(s)) falha("Pattern", "Informar somente dígitos");
    if (campo.tamanho && (s.length < campo.tamanho[0] || s.length > campo.tamanho[1])) falha("Size", `tamanho deve ser entre ${campo.tamanho[0]} e ${campo.tamanho[1]}`);
  } else if (campo.t === "decimal") {
    const d = v as Decimal;
    if (campo.positivo && d.sinal() < 0) falha("PositiveOrZero", "deve ser maior ou igual a 0");
    if (campo.casas) {
      const [i, f] = campo.casas;
      const s = d.semZeros();
      if (d.inteiros() > i || Math.max(s.escala, 0) > f) falha("Digits", `valor númerico fora do limite (<${i} dígito>.<${f} dígitos> esperar)`);
    }
    if (campo.maximo && d.comparar(Decimal.de(campo.maximo)) > 0) falha("DecimalMax", `deve ser menor que ou igual a ${campo.maximo}`);
    if (campo.minimo && d.comparar(Decimal.de(campo.minimo)) < 0) falha("DecimalMin", `deve ser maior que ou igual a ${campo.minimo}`);
  } else if (campo.t === "inteiro") {
    const n = v as number;
    if (campo.min !== undefined && n < campo.min) falha("Min", `deve ser maior que ou igual à ${campo.min}`);
    if (campo.max !== undefined && n > campo.max) falha("Max", `deve ser menor que ou igual à ${campo.max}`);
    if (campo.positivo && n <= 0) falha("Positive", "deve ser maior que 0");
  } else if (campo.t === "lista" && campo.naoVazia && (v as unknown[]).length === 0) falha("NotEmpty", "não deve estar vazio");
}

function converterObjeto(forma: Forma, v: Json, violacoes: Violacao[], caminho: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v) || v instanceof Numero) {
    const origem = Array.isArray(v) ? "Array value (token `JsonToken.START_ARRAY`)" : `${typeof v === "string" ? "String" : "Number"} value`;
    if (typeof v === "string") {
      throw new ErroDeLeitura(`Cannot construct instance of \`${forma.nome}\` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('${v}')`);
    }
    throw new ErroDeLeitura(`Cannot deserialize value of type \`${forma.nome}\` from ${origem}`);
  }
  for (const [nome, campo] of Object.entries(forma.campos)) {
    if (campo.t === "lista" && campo.maximo !== undefined && quantidadeNaChave(v, nome) > campo.maximo) {
      throw new ErroDeLeitura(campo.excesso ?? "Quantidade de itens acima do limite");
    }
  }
  const saida: Record<string, unknown> = {};
  for (const [nome, valorJson] of Object.entries(v)) {
    if (!Object.hasOwn(forma.campos, nome)) continue;
    const campo = forma.campos[nome]!;
    saida[nome] = converter(campo, nome, valorJson, violacoes, caminho ? `${caminho}.${nome}` : nome);
  }
  for (const [nome, anterior] of repetidos.get(v) ?? []) {
    if (Object.hasOwn(forma.campos, nome)) converter(forma.campos[nome]!, nome, anterior, [], nome);
  }
  for (const [nome, campo] of Object.entries(forma.campos)) {
    const prefixo = campo.t === "decimal" && campo.em ? (caminho ? `${caminho}.${campo.em}` : campo.em) : caminho;
    validar(campo, saida[nome], prefixo ? `${prefixo}.${nome}` : nome, violacoes);
  }
  return saida;
}

const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function conferir<T>(forma: Forma, corpo: Json): { valor: T; violacoes: Violacao[] } {
  const violacoes: Violacao[] = [];
  const valor = converterObjeto(forma, corpo, violacoes, "");
  return { valor: valor as T, violacoes };
}

export function receber<T>(forma: Forma, corpo: Json): T {
  const { valor, violacoes } = conferir<T>(forma, corpo);
  if (violacoes.length) {
    violacoes.sort((a, b) => ordinal(a.caminho, b.caminho) || ordinal(a.mensagem, b.mensagem));
    throw new ErroDeCampos(violacoes.map((v) => `${v.caminho}: ${v.mensagem}`));
  }
  return valor;
}
