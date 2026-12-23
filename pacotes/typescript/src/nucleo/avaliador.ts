import { Decimal } from "./decimal.js";

type No =
  | { op: "n"; valor: Decimal }
  | { op: "v"; nome: string }
  | { op: "neg"; a: No }
  | { op: "+" | "-" | "*" | "/"; a: No; b: No };

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|([-+*/()]))/y;
const LIMITE_TEXTO = 1000;
const LIMITE_NIVEL = 64;
const cache = new Map<string, No>();

function analisar(expressao: string): No {
  if (expressao.length > LIMITE_TEXTO) throw new SyntaxError("Expressão longa demais");
  const texto = expressao.trimEnd();
  const tokens: [string, string][] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < texto.length) {
    const m = TOKEN.exec(texto);
    if (!m) throw new SyntaxError("Expressão inválida");
    tokens.push(m[1] ? ["n", m[1]] : m[2] ? ["v", m[2]] : ["o", m[3]!]);
  }
  let i = 0;
  let nivel = 0;
  const eh = (s: string): boolean => tokens[i]?.[0] === "o" && tokens[i]![1] === s;
  const fator = (): No => {
    if (++nivel > LIMITE_NIVEL) throw new SyntaxError("Expressão aninhada demais");
    const t = tokens[i++];
    let no: No;
    if (!t) throw new SyntaxError("Expressão incompleta");
    if (t[0] === "n") no = { op: "n", valor: Decimal.de(t[1]) };
    else if (t[0] === "v") no = { op: "v", nome: t[1] };
    else if (t[1] === "-") no = { op: "neg", a: fator() };
    else if (t[1] === "(") {
      no = soma();
      if (!eh(")")) throw new SyntaxError("Parêntese sem fechamento");
      i++;
    } else throw new SyntaxError("Expressão inválida");
    nivel--;
    return no;
  };
  const termo = (): No => {
    let a = fator();
    let n = 0;
    while (eh("*") || eh("/")) {
      if (++n > LIMITE_NIVEL) throw new SyntaxError("Expressão longa demais");
      const op = tokens[i++]![1] as "*" | "/";
      a = { op, a, b: fator() };
    }
    return a;
  };
  const soma = (): No => {
    let a = termo();
    let n = 0;
    while (eh("+") || eh("-")) {
      if (++n > LIMITE_NIVEL) throw new SyntaxError("Expressão longa demais");
      const op = tokens[i++]![1] as "+" | "-";
      a = { op, a, b: termo() };
    }
    return a;
  };
  const raiz = soma();
  if (i !== tokens.length) throw new SyntaxError("Expressão inválida");
  return raiz;
}

function resolver(no: No, variaveis: ReadonlyMap<string, Decimal>): Decimal {
  switch (no.op) {
    case "n":
      return no.valor;
    case "v": {
      const v = variaveis.get(no.nome);
      if (v === undefined) throw new ReferenceError(`Variável desconhecida: ${no.nome}`);
      return v;
    }
    case "neg":
      return Decimal.ZERO.menos(resolver(no.a, variaveis));
    default: {
      const a = resolver(no.a, variaveis);
      const b = resolver(no.b, variaveis);
      if (no.op === "+") return a.mais(b);
      if (no.op === "-") return a.menos(b);
      if (no.op === "*") return a.vezes(b);
      return a.dividir(b);
    }
  }
}

export function avaliar(expressao: string, variaveis: ReadonlyMap<string, Decimal>): Decimal {
  const direto = variaveis.get(expressao.trim());
  if (direto !== undefined) return direto;
  let no = cache.get(expressao);
  if (!no) {
    no = analisar(expressao);
    if (cache.size < 512) cache.set(expressao, no);
  }
  return resolver(no, variaveis);
}
