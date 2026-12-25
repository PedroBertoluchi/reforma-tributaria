import { Decimal } from "./decimal.js";

export class Numero {
  constructor(readonly texto: string) {}
}
export type Json = null | boolean | string | Numero | Json[] | ObjetoJson;
export type ObjetoJson = { [campo: string]: Json };
export class ErroDeLeitura extends Error {}
export class ErroDeCorpoAusente extends ErroDeLeitura {}
export const repetidos = new WeakMap<object, [string, Json][]>();

export const LIMITE_TAMANHO = 4 * 1024 * 1024;
export const LIMITE_DE_LISTA = 2000;
const LIMITE_PROFUNDIDADE = 64;
const LIMITE_DIGITOS = 1000;
const NUMERO = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESPACO = /[ \t\n\r]*/y;
const PALAVRAS: [string, Json][] = [
  ["true", true],
  ["false", false],
  ["null", null],
];

export function quantidadeNaChave(objeto: ObjetoJson, nome: string): number {
  const atual = objeto[nome];
  let total = Array.isArray(atual) ? atual.length : 0;
  for (const [chave, anterior] of repetidos.get(objeto) ?? []) {
    if (chave === nome && Array.isArray(anterior)) total += anterior.length;
  }
  return total;
}

function passaDoTamanho(texto: string): boolean {
  if (texto.length * 3 <= LIMITE_TAMANHO) return false;
  let bytes = texto.length;
  for (let i = 0; i < texto.length && bytes <= LIMITE_TAMANHO; i++) {
    const unidade = texto.charCodeAt(i);
    if (unidade > 0x7f) bytes += unidade > 0x7ff && (unidade < 0xd800 || unidade > 0xdfff) ? 2 : 1;
  }
  return bytes > LIMITE_TAMANHO;
}

function conferirNumero(numero: string): void {
  if (numero.length > LIMITE_DIGITOS) {
    throw new ErroDeLeitura(`Number value length (${numero.length}) exceeds the maximum allowed (${LIMITE_DIGITOS})`);
  }
  try {
    Decimal.de(numero, LIMITE_DIGITOS);
  } catch {
    throw new ErroDeLeitura("Número fora dos limites");
  }
}

function guardarRepetido(objeto: ObjetoJson, campo: string): void {
  let anteriores = repetidos.get(objeto);
  if (!anteriores) repetidos.set(objeto, (anteriores = []));
  anteriores.push([campo, objeto[campo]!]);
}

class LeitorDeJson {
  private posicao: number;

  constructor(private readonly texto: string) {
    this.posicao = texto.charCodeAt(0) === 0xfeff ? 1 : 0;
  }

  lerDocumento(aceitaSobra: boolean): Json | undefined {
    this.pularEspacos();
    if (this.acabou()) return undefined;
    const raiz = this.lerValor(0);
    this.pularEspacos();
    if (!aceitaSobra && !this.acabou()) throw new ErroDeLeitura(`Trailing token at position ${this.posicao}`);
    return raiz;
  }

  private lerValor(nivel: number, contexto = ""): Json {
    if (nivel > LIMITE_PROFUNDIDADE) throw new ErroDeLeitura("Aninhamento excede o limite permitido");
    this.pularEspacos();
    switch (this.atual()) {
      case '"':
        return this.lerTexto();
      case "{":
        return this.lerObjeto(nivel);
      case "[":
        return this.lerLista(nivel);
      default:
        return this.lerNumero() ?? this.lerPalavra(contexto);
    }
  }

  private lerObjeto(nivel: number): ObjetoJson {
    const contexto = " within/between Object entries";
    const objeto = Object.create(null) as ObjetoJson;
    this.lerColecao("}", contexto, () => {
      if (this.atual() !== '"') this.falhar(contexto);
      const campo = this.lerTexto();
      this.pularEspacos();
      if (!this.consumir(":")) this.falhar(contexto);
      if (Object.hasOwn(objeto, campo)) guardarRepetido(objeto, campo);
      objeto[campo] = this.lerValor(nivel + 1, contexto);
    });
    return objeto;
  }

  private lerLista(nivel: number): Json[] {
    const contexto = " within/between Array entries";
    const lista: Json[] = [];
    this.lerColecao("]", contexto, () => lista.push(this.lerValor(nivel + 1, contexto)));
    return lista;
  }

  private lerColecao(fim: "}" | "]", contexto: string, lerElemento: () => void): void {
    this.posicao++;
    this.pularEspacos();
    if (this.consumir(fim)) return;
    for (;;) {
      this.pularEspacos();
      if (this.acabou()) this.falhar(contexto);
      lerElemento();
      this.pularEspacos();
      if (this.consumir(fim)) return;
      if (!this.consumir(",")) this.falhar(contexto);
    }
  }

  private lerTexto(): string {
    const inicio = this.posicao++;
    while (!this.acabou() && this.atual() !== '"') this.posicao += this.atual() === "\\" ? 2 : 1;
    if (this.acabou()) this.falhar(": was expecting closing quote for a string value");
    this.posicao++;
    try {
      return JSON.parse(this.texto.slice(inicio, this.posicao)) as string;
    } catch {
      throw new ErroDeLeitura(`Unexpected character at position ${inicio}`);
    }
  }

  private lerNumero(): Numero | undefined {
    NUMERO.lastIndex = this.posicao;
    const numero = NUMERO.exec(this.texto)?.[0];
    if (numero === undefined) return undefined;
    this.posicao = NUMERO.lastIndex;
    conferirNumero(numero);
    return new Numero(numero);
  }

  private lerPalavra(contexto: string): Json {
    for (const [palavra, valor] of PALAVRAS) {
      if (this.texto.startsWith(palavra, this.posicao)) {
        this.posicao += palavra.length;
        return valor;
      }
    }
    return this.falhar(contexto);
  }

  private atual(): string | undefined {
    return this.texto[this.posicao];
  }

  private acabou(): boolean {
    return this.posicao >= this.texto.length;
  }

  private consumir(simbolo: string): boolean {
    if (this.atual() !== simbolo) return false;
    this.posicao++;
    return true;
  }

  private pularEspacos(): void {
    ESPACO.lastIndex = this.posicao;
    ESPACO.exec(this.texto);
    this.posicao = ESPACO.lastIndex;
  }

  private falhar(contexto: string): never {
    if (this.acabou()) throw new ErroDeLeitura(`Unexpected end-of-input${contexto}`);
    throw new ErroDeLeitura(`Unexpected character at position ${this.posicao}`);
  }
}

export function lerJson(texto: string, aceitaSobra = false): Json | undefined {
  if (passaDoTamanho(texto)) throw new ErroDeLeitura("Corpo da requisição grande demais");
  return new LeitorDeJson(texto).lerDocumento(aceitaSobra);
}
