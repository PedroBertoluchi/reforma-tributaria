using System.Globalization;
using System.Numerics;
using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Decimal exato de precisão arbitrária: Valor dividido por 10 elevado a Escala.</summary>
/// <param name="Valor">Inteiro sem a vírgula.</param>
/// <param name="Escala">Casas decimais.</param>
[JsonConverter(typeof(ConversorDeDecimal))]
public readonly record struct DecimalExato(BigInteger Valor, int Escala) : IComparable<DecimalExato>
{
    private const int Precisao = 34;
    private const int LimiteDeEscala = 1000;
    private const int LimiteDeTexto = 1000;
    private const int CasasDoDecimal = 28;
    private static readonly BigInteger MaiorDecimal = new(decimal.MaxValue);

    /// <summary>Zero.</summary>
    public static DecimalExato Zero => default;

    /// <summary>Converte de decimal, mantendo as casas.</summary>
    /// <param name="valor">Valor.</param>
    public static implicit operator DecimalExato(decimal valor) => Ler(valor.ToString(CultureInfo.InvariantCulture));

    /// <summary>Converte de inteiro.</summary>
    /// <param name="valor">Valor.</param>
    public static implicit operator DecimalExato(long valor) => new(valor, 0);

    /// <summary>Converte para decimal; gera OverflowException se não couber sem perder casas.</summary>
    /// <param name="valor">Valor.</param>
    public static explicit operator decimal(DecimalExato valor) => valor.ParaDecimal();

    /// <summary>Converte para decimal sem arredondar, mantendo as casas que couberem.</summary>
    /// <exception cref="OverflowException">Mais de 28 casas significativas ou valor além do limite do decimal.</exception>
    public decimal ParaDecimal()
    {
        if (Valor.IsZero)
        {
            return new decimal(0, 0, 0, false, (byte)Math.Clamp(Escala, 0, CasasDoDecimal));
        }

        var modulo = BigInteger.Abs(Valor);
        var escala = Escala;
        if (escala < 0 && escala >= -CasasDoDecimal)
        {
            modulo *= Dez(-escala);
            escala = 0;
        }

        while (escala > 0 && (escala > CasasDoDecimal || modulo > MaiorDecimal) && (modulo % 10).IsZero)
        {
            modulo /= 10;
            escala--;
        }

        if (escala is < 0 or > CasasDoDecimal || modulo > MaiorDecimal)
        {
            throw new OverflowException(
                "O número não cabe em decimal sem perder casas: o limite é de 28 casas e de 79228162514264337593543950335 sem a vírgula");
        }

        return new decimal(
            (int)(uint)(modulo & uint.MaxValue),
            (int)(uint)((modulo >> 32) & uint.MaxValue),
            (int)(uint)(modulo >> 64),
            Valor.Sign < 0,
            (byte)escala);
    }

    /// <summary>Sinal: -1, 0 ou 1.</summary>
    public int Sinal => Valor.Sign;

    /// <summary>Quantidade de dígitos antes da vírgula.</summary>
    public int DigitosInteiros => Digitos(Valor) - Escala;

    private static BigInteger Dez(int n) => BigInteger.Pow(10, n);

    private static string Modulo(BigInteger v) => BigInteger.Abs(v).ToString(CultureInfo.InvariantCulture);

    private static int Digitos(BigInteger v) => Modulo(v).Length;

    /// <summary>Tenta ler um número em texto.</summary>
    /// <param name="texto">Número com ponto decimal.</param>
    /// <param name="resultado">Número lido.</param>
    public static bool TentarLer(string? texto, out DecimalExato resultado)
    {
        resultado = default;
        if (string.IsNullOrEmpty(texto) || texto.Length > LimiteDeTexto)
        {
            return false;
        }

        var mantissa = texto;
        var expoente = 0;
        var e = texto.AsSpan().IndexOfAny('e', 'E');
        if (e >= 0)
        {
            if (!int.TryParse(texto.AsSpan(e + 1), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out expoente)
                || expoente is > LimiteDeEscala or < -LimiteDeEscala)
            {
                return false;
            }

            mantissa = texto[..e];
        }

        var ponto = mantissa.IndexOf('.', StringComparison.Ordinal);
        var digitos = ponto < 0 ? mantissa : mantissa.Remove(ponto, 1);
        var inicio = digitos.Length > 0 && digitos[0] is '-' or '+' ? 1 : 0;
        if (digitos.Length == inicio || digitos.AsSpan(inicio).IndexOfAnyExceptInRange('0', '9') >= 0)
        {
            return false;
        }

        var escala = (ponto < 0 ? 0 : mantissa.Length - ponto - 1) - expoente;
        if (escala is > LimiteDeEscala or < -LimiteDeEscala)
        {
            return false;
        }

        resultado = new DecimalExato(BigInteger.Parse(digitos, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture), escala);
        return true;
    }

    /// <summary>Lê um número em texto.</summary>
    /// <param name="texto">Número com ponto decimal.</param>
    public static DecimalExato Ler(string texto) =>
        TentarLer(texto, out var v) ? v : throw new FormatException("Número decimal inválido");

    private BigInteger NaEscala(int escala) => Valor * Dez(escala - Escala);

    /// <summary>Soma exata.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static DecimalExato operator +(DecimalExato a, DecimalExato b)
    {
        var s = Math.Max(a.Escala, b.Escala);
        return new DecimalExato(a.NaEscala(s) + b.NaEscala(s), s);
    }

    /// <summary>Subtração exata.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static DecimalExato operator -(DecimalExato a, DecimalExato b)
    {
        var s = Math.Max(a.Escala, b.Escala);
        return new DecimalExato(a.NaEscala(s) - b.NaEscala(s), s);
    }

    /// <summary>Multiplicação exata.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static DecimalExato operator *(DecimalExato a, DecimalExato b) => new(a.Valor * b.Valor, a.Escala + b.Escala);

    /// <summary>Divisão como a do oficial, com 34 dígitos quando não é exata.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static DecimalExato operator /(DecimalExato a, DecimalExato b)
    {
        if (b.Valor.IsZero)
        {
            throw new DivideByZeroException(a.Valor.IsZero ? "Division undefined" : "Division by zero");
        }

        var preferida = a.Escala - b.Escala;
        if (a.Valor.IsZero)
        {
            return new DecimalExato(BigInteger.Zero, preferida);
        }

        var deslocamento = Math.Max(0, Precisao + 1 + Digitos(b.Valor) - Digitos(a.Valor));
        var quociente = BigInteger.DivRem(a.Valor * Dez(deslocamento), b.Valor, out var resto);
        var escala = preferida + deslocamento;
        var excesso = Digitos(quociente) - Precisao;
        if (excesso > 0)
        {
            var divisor = Dez(excesso);
            var mantido = BigInteger.DivRem(quociente, divisor, out var cortado);
            var comparacao = (BigInteger.Abs(cortado) * 2).CompareTo(divisor);
            if (comparacao > 0 || (comparacao == 0 && (!resto.IsZero || !mantido.IsEven)))
            {
                mantido += a.Valor.Sign * b.Valor.Sign;
            }

            resto = resto.IsZero && cortado.IsZero ? BigInteger.Zero : BigInteger.One;
            quociente = mantido;
            escala -= excesso;
            if (Digitos(quociente) > Precisao)
            {
                quociente /= 10;
                escala--;
            }
        }

        while (resto.IsZero && escala > preferida && (quociente % 10).IsZero)
        {
            quociente /= 10;
            escala--;
        }

        return new DecimalExato(quociente, escala);
    }

    /// <summary>Ajusta as casas com arredondamento HALF_EVEN.</summary>
    /// <param name="escala">Casas.</param>
    public DecimalExato ComEscala(int escala)
    {
        if (escala >= Escala)
        {
            return new DecimalExato(NaEscala(escala), escala);
        }

        var divisor = Dez(Escala - escala);
        var quociente = BigInteger.DivRem(Valor, divisor, out var resto);
        var comparacao = (BigInteger.Abs(resto) * 2).CompareTo(divisor);
        if (comparacao > 0 || (comparacao == 0 && !quociente.IsEven))
        {
            quociente += Valor.Sign;
        }

        return new DecimalExato(quociente, escala);
    }

    /// <summary>Corta as casas a mais.</summary>
    /// <param name="escala">Casas.</param>
    public DecimalExato Truncar(int escala) =>
        escala >= Escala ? ComEscala(escala) : new DecimalExato(Valor / Dez(Escala - escala), escala);

    /// <summary>Divide por 10 elevado a casas.</summary>
    /// <param name="casas">Casas.</param>
    public DecimalExato MoverPontoEsquerda(int casas)
    {
        var escala = Escala + casas;
        return escala >= 0 ? new DecimalExato(Valor, escala) : new DecimalExato(Valor * Dez(-escala), 0);
    }

    /// <summary>Multiplica por 10 elevado a casas.</summary>
    /// <param name="casas">Casas.</param>
    public DecimalExato MoverPontoDireita(int casas) => MoverPontoEsquerda(-casas);

    /// <summary>Compara pelo valor.</summary>
    /// <param name="other">Outro número.</param>
    public int CompareTo(DecimalExato other)
    {
        var s = Math.Max(Escala, other.Escala);
        return NaEscala(s).CompareTo(other.NaEscala(s));
    }

    /// <summary>Menor que.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static bool operator <(DecimalExato a, DecimalExato b) => a.CompareTo(b) < 0;

    /// <summary>Maior que.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static bool operator >(DecimalExato a, DecimalExato b) => a.CompareTo(b) > 0;

    /// <summary>Menor ou igual.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static bool operator <=(DecimalExato a, DecimalExato b) => a.CompareTo(b) <= 0;

    /// <summary>Maior ou igual.</summary>
    /// <param name="a">Primeiro.</param>
    /// <param name="b">Segundo.</param>
    public static bool operator >=(DecimalExato a, DecimalExato b) => a.CompareTo(b) >= 0;

    /// <summary>Texto sem notação científica.</summary>
    public string TextoSimples()
    {
        var digitos = Modulo(Valor);
        if (Escala < 0)
        {
            digitos = Valor.IsZero ? "0" : digitos + new string('0', -Escala);
        }
        else if (Escala > 0)
        {
            digitos = digitos.PadLeft(Escala + 1, '0');
            digitos = digitos[..^Escala] + "." + digitos[^Escala..];
        }

        return Valor.Sign < 0 ? "-" + digitos : digitos;
    }

    /// <summary>Texto como o do BigDecimal do Java.</summary>
    public override string ToString()
    {
        var digitos = Modulo(Valor);
        var ajustado = digitos.Length - 1 - Escala;
        if (Escala >= 0 && ajustado >= -6)
        {
            return TextoSimples();
        }

        var mantissa = digitos.Length > 1 ? digitos[..1] + "." + digitos[1..] : digitos;
        var expoente = (ajustado > 0 ? "+" : "") + ajustado.ToString(CultureInfo.InvariantCulture);
        return (Valor.Sign < 0 ? "-" : "") + mantissa + (ajustado == 0 ? "" : "E" + expoente);
    }
}
