const LIMITE = 200;
const POTENCIAS: bigint[] = [1n];
function potenciaDeDez(expoente: number): bigint {
  for (let i = POTENCIAS.length; i <= expoente && i < 128; i++) POTENCIAS.push(POTENCIAS[i - 1]! * 10n);
  return expoente < 128 ? POTENCIAS[expoente]! : 10n ** BigInt(expoente);
}
const absoluto = (inteiro: bigint): bigint => (inteiro < 0n ? -inteiro : inteiro);
const digitos = (inteiro: bigint): number => absoluto(inteiro).toString().length;

export type Modo = "par" | "baixo";

function arredondar(numerador: bigint, divisor: bigint, modo: Modo): bigint {
  const quociente = numerador / divisor;
  const resto = numerador % divisor;
  if (resto === 0n || modo === "baixo") return quociente;
  const dobro = absoluto(resto) * 2n;
  const modulo = absoluto(divisor);
  const sobe = dobro > modulo || (dobro === modulo && quociente % 2n !== 0n);
  if (!sobe) return quociente;
  return quociente + (numerador < 0n !== divisor < 0n ? -1n : 1n);
}

export class Decimal {
  private constructor(
    readonly valor: bigint,
    readonly escala: number,
  ) {}

  static readonly ZERO = new Decimal(0n, 0);
  static readonly UM = new Decimal(1n, 0);

  static criar(valor: bigint, escala: number): Decimal {
    return new Decimal(valor, escala);
  }

  static de(texto: string, limite = LIMITE): Decimal {
    if (texto.length > limite) throw new RangeError("Número inválido");
    const achado = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,6}))?$/.exec(texto);
    if (!achado || !(achado[2] || achado[3])) throw new RangeError("Número inválido");
    const [, sinal, inteira = "", fracao = "", expoente = 0] = achado;
    const escala = fracao.length - Number(expoente);
    if (Math.abs(escala) > limite) throw new RangeError("Número inválido");
    const valor = BigInt(inteira + fracao);
    return new Decimal(sinal === "-" ? -valor : valor, escala);
  }

  static somar(valores: (Decimal | undefined)[]): Decimal {
    return valores.reduce<Decimal>((total, parcela) => (parcela ? total.mais(parcela) : total), Decimal.ZERO);
  }

  private alinhar(outro: Decimal): { esquerda: bigint; direita: bigint; escala: number } {
    const escala = Math.max(this.escala, outro.escala);
    const esquerda = this.valor * potenciaDeDez(escala - this.escala);
    const direita = outro.valor * potenciaDeDez(escala - outro.escala);
    return { esquerda, direita, escala };
  }

  mais(outro: Decimal): Decimal {
    const { esquerda, direita, escala } = this.alinhar(outro);
    return new Decimal(esquerda + direita, escala);
  }

  menos(outro: Decimal): Decimal {
    const { esquerda, direita, escala } = this.alinhar(outro);
    return new Decimal(esquerda - direita, escala);
  }

  vezes(outro: Decimal): Decimal {
    const produto = new Decimal(this.valor * outro.valor, this.escala + outro.escala);
    if (Math.abs(produto.escala) > 4000 || absoluto(produto.valor) >= potenciaDeDez(4000)) {
      throw new RangeError("Número fora dos limites");
    }
    return produto;
  }

  dividir(outro: Decimal): Decimal {
    if (outro.valor === 0n) throw new RangeError(this.valor === 0n ? "Division undefined" : "Division by zero");
    const preferida = this.escala - outro.escala;
    if (this.valor === 0n) return new Decimal(0n, preferida);
    const extra = Math.max(0, 36 - digitos(this.valor) + digitos(outro.valor));
    const numerador = this.valor * potenciaDeDez(extra);
    let quociente = numerador / outro.valor;
    const temResto = numerador % outro.valor !== 0n;
    let escala = preferida + extra;
    const sobra = digitos(quociente) - 34;
    if (sobra > 0) {
      let comGuarda = quociente * 10n;
      if (temResto) comGuarda += numerador < 0n !== outro.valor < 0n ? -1n : 1n;
      quociente = arredondar(comGuarda, potenciaDeDez(sobra + 1), "par");
      escala -= sobra;
      if (digitos(quociente) > 34) {
        quociente /= 10n;
        escala -= 1;
      }
    }
    while (escala > preferida && quociente % 10n === 0n) {
      quociente /= 10n;
      escala -= 1;
    }
    return new Decimal(quociente, escala);
  }

  comEscala(casas: number, modo: Modo = "par"): Decimal {
    if (casas >= this.escala) return new Decimal(this.valor * potenciaDeDez(casas - this.escala), casas);
    return new Decimal(arredondar(this.valor, potenciaDeDez(this.escala - casas), modo), casas);
  }

  pontoEsquerda(casas: number): Decimal {
    const deslocado = new Decimal(this.valor, this.escala + casas);
    return deslocado.escala < 0 ? deslocado.comEscala(0) : deslocado;
  }

  pontoDireita(casas: number): Decimal {
    return this.pontoEsquerda(-casas);
  }

  semZeros(): Decimal {
    if (this.valor === 0n) return Decimal.ZERO;
    let valor = this.valor;
    let escala = this.escala;
    while (valor % 10n === 0n) {
      valor /= 10n;
      escala -= 1;
    }
    return new Decimal(valor, escala);
  }

  sinal(): number {
    if (this.valor > 0n) return 1;
    return this.valor < 0n ? -1 : 0;
  }

  comparar(outro: Decimal): number {
    const { esquerda, direita } = this.alinhar(outro);
    if (esquerda > direita) return 1;
    return esquerda < direita ? -1 : 0;
  }

  inteiros(): number {
    return digitos(this.valor) - this.escala;
  }

  textoPlano(): string {
    const sinal = this.valor < 0n ? "-" : "";
    const semSinal = absoluto(this.valor).toString();
    if (this.escala <= 0) return sinal + (this.valor === 0n ? "0" : semSinal + "0".repeat(-this.escala));
    const preenchido = semSinal.padStart(this.escala + 1, "0");
    return `${sinal}${preenchido.slice(0, -this.escala)}.${preenchido.slice(-this.escala)}`;
  }

  toString(): string {
    const semSinal = absoluto(this.valor).toString();
    const expoente = semSinal.length - 1 - this.escala;
    if (this.escala >= 0 && expoente >= -6) return this.textoPlano();
    const mantissa = semSinal.length > 1 ? `${semSinal[0]}.${semSinal.slice(1)}` : semSinal;
    return `${this.valor < 0n ? "-" : ""}${mantissa}E${expoente >= 0 ? "+" : ""}${expoente}`;
  }
}
