import { Decimal } from "./decimal.js";

export class Numero {
  constructor(readonly texto: string) {}
}
export type Json = null | boolean | string | Numero | Json[] | { [campo: string]: Json };
export class ErroDeLeitura extends Error {}
export const repetidos = new WeakMap<object, [string, Json][]>();

export const LIMITE_TAMANHO = 4 * 1024 * 1024;
export const LIMITE_DE_LISTA = 2000;
const LIMITE_PROFUNDIDADE = 64;
const LIMITE_DIGITOS = 1000;
const NUMERO = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESPACO = /[ \t\n\r]*/y;
const PALAVRAS: [string, Json][] = [["true", true], ["false", false], ["null", null]];

export function quantidadeNaChave(objeto: { [campo: string]: Json }, nome: string): number {
  const atual = objeto[nome];
  let total = Array.isArray(atual) ? atual.length : 0;
  for (const [chave, anterior] of repetidos.get(objeto) ?? []) if (chave === nome && Array.isArray(anterior)) total += anterior.length;
  return total;
}

function passaDoTamanho(texto: string): boolean {
  if (texto.length * 3 <= LIMITE_TAMANHO) return false;
  let bytes = texto.length;
  for (let i = 0; i < texto.length && bytes <= LIMITE_TAMANHO; i++) {
    const c = texto.charCodeAt(i);
    if (c > 0x7f) bytes += c > 0x7ff && (c < 0xd800 || c > 0xdfff) ? 2 : 1;
  }
  return bytes > LIMITE_TAMANHO;
}

export function lerJson(texto: string, aceitaSobra = false): Json | undefined {
  if (passaDoTamanho(texto)) throw new ErroDeLeitura("Corpo da requisição grande demais");
  let i = texto.charCodeAt(0) === 0xfeff ? 1 : 0;
  const pular = (): void => {
    ESPACO.lastIndex = i;
    ESPACO.exec(texto);
    i = ESPACO.lastIndex;
  };
  const falhar = (contexto: string): never => {
    if (i >= texto.length) throw new ErroDeLeitura(`Unexpected end-of-input${contexto}`);
    throw new ErroDeLeitura(`Unexpected character at position ${i}`);
  };
  const cadeia = (): string => {
    const inicio = i++;
    while (i < texto.length && texto[i] !== '"') i += texto[i] === "\\" ? 2 : 1;
    if (i >= texto.length) falhar(": was expecting closing quote for a string value");
    i++;
    try {
      return JSON.parse(texto.slice(inicio, i)) as string;
    } catch {
      throw new ErroDeLeitura(`Unexpected character at position ${inicio}`);
    }
  };
  const valor = (nivel: number, dentro = ""): Json => {
    if (nivel > LIMITE_PROFUNDIDADE) throw new ErroDeLeitura("Aninhamento excede o limite permitido");
    pular();
    const c = texto[i];
    if (c === '"') return cadeia();
    if (c === "{" || c === "[") {
      i++;
      const objeto = c === "{";
      const contexto = objeto ? " within/between Object entries" : " within/between Array entries";
      const mapa: { [campo: string]: Json } = Object.create(null) as { [campo: string]: Json };
      const lista: Json[] = [];
      const fim = objeto ? "}" : "]";
      pular();
      if (texto[i] === fim) {
        i++;
        return objeto ? mapa : lista;
      }
      for (;;) {
        pular();
        if (i >= texto.length) falhar(contexto);
        if (objeto) {
          if (texto[i] !== '"') falhar(contexto);
          const campo = cadeia();
          pular();
          if (texto[i] !== ":") falhar(contexto);
          i++;
          if (Object.hasOwn(mapa, campo)) {
            let lista = repetidos.get(mapa);
            if (!lista) repetidos.set(mapa, (lista = []));
            lista.push([campo, mapa[campo]!]);
          }
          mapa[campo] = valor(nivel + 1, contexto);
        } else lista.push(valor(nivel + 1, contexto));
        pular();
        if (texto[i] === ",") i++;
        else if (texto[i] === fim) {
          i++;
          return objeto ? mapa : lista;
        } else falhar(contexto);
      }
    }
    NUMERO.lastIndex = i;
    const n = NUMERO.exec(texto)?.[0];
    if (n !== undefined) {
      i = NUMERO.lastIndex;
      if (n.length > LIMITE_DIGITOS) throw new ErroDeLeitura(`Number value length (${n.length}) exceeds the maximum allowed (${LIMITE_DIGITOS})`);
      try {
        Decimal.de(n);
      } catch {
        throw new ErroDeLeitura("Número fora dos limites");
      }
      return new Numero(n);
    }
    for (const [palavra, v] of PALAVRAS) {
      if (texto.startsWith(palavra, i)) {
        i += palavra.length;
        return v;
      }
    }
    return falhar(dentro);
  };
  pular();
  if (i >= texto.length) return undefined;
  const raiz = valor(0);
  pular();
  if (!aceitaSobra && i < texto.length) throw new ErroDeLeitura(`Trailing token at position ${i}`);
  return raiz;
}
