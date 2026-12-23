const POTENCIAS: bigint[] = [1n];
function pot(n: number): bigint {
  for (let i = POTENCIAS.length; i <= n && i < 128; i++) POTENCIAS.push(POTENCIAS[i - 1]! * 10n);
  return n < 128 ? POTENCIAS[n]! : 10n ** BigInt(n);
}
const abs = (v: bigint): bigint => (v < 0n ? -v : v);
const digitos = (v: bigint): number => abs(v).toString().length;

export type Modo = "par" | "baixo";

function arredondar(n: bigint, d: bigint, modo: Modo): bigint {
  let q = n / d;
  const r = n % d;
  if (r === 0n || modo === "baixo") return q;
  const dobro = abs(r) * 2n;
  const divisor = abs(d);
  if (dobro > divisor || (dobro === divisor && q % 2n !== 0n)) q += n < 0n !== d < 0n ? -1n : 1n;
  return q;
}

export class Decimal {
  private constructor(readonly valor: bigint, readonly escala: number) {}

  static readonly ZERO = new Decimal(0n, 0);
  static readonly UM = new Decimal(1n, 0);

  static criar(valor: bigint, escala: number): Decimal {
    return new Decimal(valor, escala);
  }

  static de(texto: string): Decimal {
    if (texto.length > 1100) throw new RangeError("Número inválido");
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,6}))?$/.exec(texto);
    if (!m || !(m[2] || m[3])) throw new RangeError("Número inválido");
    const fracao = m[3] ?? "";
    const escala = fracao.length - Number(m[4] ?? 0);
    if (Math.abs(escala) > 1100) throw new RangeError("Número inválido");
    const valor = BigInt((m[2] ?? "") + fracao);
    return new Decimal(m[1] === "-" ? -valor : valor, escala);
  }

  private alinhar(o: Decimal): [bigint, bigint, number] {
    const e = Math.max(this.escala, o.escala);
    return [this.valor * pot(e - this.escala), o.valor * pot(e - o.escala), e];
  }

  mais(o: Decimal): Decimal {
    const [a, b, e] = this.alinhar(o);
    return new Decimal(a + b, e);
  }

  menos(o: Decimal): Decimal {
    const [a, b, e] = this.alinhar(o);
    return new Decimal(a - b, e);
  }

  vezes(o: Decimal): Decimal {
    const r = new Decimal(this.valor * o.valor, this.escala + o.escala);
    if (Math.abs(r.escala) > 4000 || abs(r.valor) >= pot(4000)) throw new RangeError("Número fora dos limites");
    return r;
  }

  dividir(o: Decimal): Decimal {
    if (o.valor === 0n) throw new RangeError(this.valor === 0n ? "Division undefined" : "Division by zero");
    const preferida = this.escala - o.escala;
    if (this.valor === 0n) return new Decimal(0n, preferida);
    const extra = Math.max(0, 36 - digitos(this.valor) + digitos(o.valor));
    const n = this.valor * pot(extra);
    let q = n / o.valor;
    const resto = n % o.valor !== 0n;
    let escala = preferida + extra;
    const sobra = digitos(q) - 34;
    if (sobra > 0) {
      let base = q * 10n;
      if (resto) base += n < 0n !== o.valor < 0n ? -1n : 1n;
      q = arredondar(base, pot(sobra + 1), "par");
      escala -= sobra;
      if (digitos(q) > 34) {
        q /= 10n;
        escala -= 1;
      }
    }
    while (escala > preferida && q % 10n === 0n) {
      q /= 10n;
      escala -= 1;
    }
    return new Decimal(q, escala);
  }

  comEscala(n: number, modo: Modo = "par"): Decimal {
    if (n >= this.escala) return new Decimal(this.valor * pot(n - this.escala), n);
    return new Decimal(arredondar(this.valor, pot(this.escala - n), modo), n);
  }

  pontoEsquerda(n: number): Decimal {
    const r = new Decimal(this.valor, this.escala + n);
    return r.escala < 0 ? r.comEscala(0) : r;
  }

  pontoDireita(n: number): Decimal {
    return this.pontoEsquerda(-n);
  }

  semZeros(): Decimal {
    if (this.valor === 0n) return Decimal.ZERO;
    let v = this.valor;
    let e = this.escala;
    while (v % 10n === 0n) {
      v /= 10n;
      e -= 1;
    }
    return new Decimal(v, e);
  }

  sinal(): number {
    return this.valor > 0n ? 1 : this.valor < 0n ? -1 : 0;
  }

  comparar(o: Decimal): number {
    const [a, b] = this.alinhar(o);
    return a > b ? 1 : a < b ? -1 : 0;
  }

  inteiros(): number {
    return digitos(this.valor) - this.escala;
  }

  simples(): string {
    const sinal = this.valor < 0n ? "-" : "";
    let t = abs(this.valor).toString();
    if (this.escala <= 0) return sinal + (this.valor === 0n ? "0" : t + "0".repeat(-this.escala));
    t = t.padStart(this.escala + 1, "0");
    return `${sinal}${t.slice(0, -this.escala)}.${t.slice(-this.escala)}`;
  }

  toString(): string {
    const t = abs(this.valor).toString();
    const ajustado = t.length - 1 - this.escala;
    if (this.escala >= 0 && ajustado >= -6) return this.simples();
    const mantissa = t.length > 1 ? `${t[0]}.${t.slice(1)}` : t;
    return `${this.valor < 0n ? "-" : ""}${mantissa}E${ajustado >= 0 ? "+" : ""}${ajustado}`;
  }
}
