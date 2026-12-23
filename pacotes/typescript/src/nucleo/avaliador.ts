import { Decimal } from "./decimal.js";

type Operador = "+" | "-" | "*" | "/";

type Expressao =
  | { op: "numero"; valor: Decimal }
  | { op: "variavel"; nome: string }
  | { op: "negacao"; operando: Expressao }
  | { op: Operador; esquerda: Expressao; direita: Expressao };

interface Token {
  tipo: "numero" | "nome" | "simbolo";
  texto: string;
}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|([-+*/()]))/y;
const LIMITE_TEXTO = 1000;
const LIMITE_NIVEL = 64;
const OPERACOES: Record<Operador, (esquerda: Decimal, direita: Decimal) => Decimal> = {
  "+": (esquerda, direita) => esquerda.mais(direita),
  "-": (esquerda, direita) => esquerda.menos(direita),
  "*": (esquerda, direita) => esquerda.vezes(direita),
  "/": (esquerda, direita) => esquerda.dividir(direita),
};
const cache = new Map<string, Expressao>();

function tokenizar(expressao: string): Token[] {
  if (expressao.length > LIMITE_TEXTO) throw new SyntaxError("Expressão longa demais");
  const texto = expressao.trimEnd();
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < texto.length) {
    const achado = TOKEN.exec(texto);
    if (!achado) throw new SyntaxError("Expressão inválida");
    const [, numero, nome, simbolo] = achado;
    if (numero) tokens.push({ tipo: "numero", texto: numero });
    else if (nome) tokens.push({ tipo: "nome", texto: nome });
    else tokens.push({ tipo: "simbolo", texto: simbolo! });
  }
  return tokens;
}

function analisar(expressao: string): Expressao {
  const tokens = tokenizar(expressao);
  let posicao = 0;
  let nivel = 0;
  const segue = (simbolo: string): boolean => tokens[posicao]?.tipo === "simbolo" && tokens[posicao]!.texto === simbolo;
  const primario = (token: Token | undefined): Expressao => {
    if (!token) throw new SyntaxError("Expressão incompleta");
    if (token.tipo === "numero") return { op: "numero", valor: Decimal.de(token.texto) };
    if (token.tipo === "nome") return { op: "variavel", nome: token.texto };
    if (token.texto === "-") return { op: "negacao", operando: fator() };
    if (token.texto !== "(") throw new SyntaxError("Expressão inválida");
    const entreParenteses = soma();
    if (!segue(")")) throw new SyntaxError("Parêntese sem fechamento");
    posicao++;
    return entreParenteses;
  };
  const fator = (): Expressao => {
    if (++nivel > LIMITE_NIVEL) throw new SyntaxError("Expressão aninhada demais");
    const lido = primario(tokens[posicao++]);
    nivel--;
    return lido;
  };
  const binaria = (operadores: Operador[], proximo: () => Expressao): Expressao => {
    let esquerda = proximo();
    for (let encadeados = 1; ; encadeados++) {
      const operador = operadores.find(segue);
      if (!operador) return esquerda;
      if (encadeados > LIMITE_NIVEL) throw new SyntaxError("Expressão longa demais");
      posicao++;
      esquerda = { op: operador, esquerda, direita: proximo() };
    }
  };
  const termo = (): Expressao => binaria(["*", "/"], fator);
  const soma = (): Expressao => binaria(["+", "-"], termo);
  const raiz = soma();
  if (posicao !== tokens.length) throw new SyntaxError("Expressão inválida");
  return raiz;
}

function valorDaVariavel(nome: string, variaveis: ReadonlyMap<string, Decimal>): Decimal {
  const valor = variaveis.get(nome);
  if (valor === undefined) throw new ReferenceError(`Variável desconhecida: ${nome}`);
  return valor;
}

function resolver(expressao: Expressao, variaveis: ReadonlyMap<string, Decimal>): Decimal {
  switch (expressao.op) {
    case "numero":
      return expressao.valor;
    case "variavel":
      return valorDaVariavel(expressao.nome, variaveis);
    case "negacao":
      return Decimal.ZERO.menos(resolver(expressao.operando, variaveis));
    default: {
      const esquerda = resolver(expressao.esquerda, variaveis);
      return OPERACOES[expressao.op](esquerda, resolver(expressao.direita, variaveis));
    }
  }
}

export function avaliar(expressao: string, variaveis: ReadonlyMap<string, Decimal>): Decimal {
  const direto = variaveis.get(expressao.trim());
  if (direto !== undefined) return direto;
  let arvore = cache.get(expressao);
  if (!arvore) {
    arvore = analisar(expressao);
    if (cache.size < 512) cache.set(expressao, arvore);
  }
  return resolver(arvore, variaveis);
}
