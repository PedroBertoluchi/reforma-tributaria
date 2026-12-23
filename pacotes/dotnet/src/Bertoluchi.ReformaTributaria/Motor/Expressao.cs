namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed class Expressao
{
    private const int TamanhoMaximo = 500;
    private const int ProfundidadeMaxima = 32;

    private readonly string _texto;
    private readonly Func<string, DecimalExato?> _variavel;
    private int _posicao;

    private Expressao(string texto, Func<string, DecimalExato?> variavel)
    {
        _texto = texto;
        _variavel = variavel;
    }

    public static DecimalExato? Avaliar(string texto, Func<string, DecimalExato?> variavel)
    {
        if (texto.Length > TamanhoMaximo)
        {
            return null;
        }

        var leitor = new Expressao(texto, variavel);
        var valor = leitor.Soma(0);
        return leitor.Olhar() is null ? valor : null;
    }

    public static bool Usa(string formula, string variavel)
    {
        var inicio = 0;
        for (var i = 0; i <= formula.Length; i++)
        {
            if (i == formula.Length || !char.IsAsciiLetterOrDigit(formula[i]))
            {
                if (formula.AsSpan(inicio, i - inicio).SequenceEqual(variavel))
                {
                    return true;
                }

                inicio = i + 1;
            }
        }

        return false;
    }

    private char? Olhar()
    {
        while (_posicao < _texto.Length && char.IsWhiteSpace(_texto[_posicao]))
        {
            _posicao++;
        }

        return _posicao < _texto.Length ? _texto[_posicao] : null;
    }

    private DecimalExato? Soma(int nivel)
    {
        var acumulado = Produto(nivel);
        while (acumulado is { } atual && Olhar() is '+' or '-')
        {
            var operador = _texto[_posicao++];
            acumulado = Produto(nivel) is { } parcela ? SomarOuSubtrair(atual, operador, parcela) : null;
        }

        return acumulado;
    }

    private DecimalExato? Produto(int nivel)
    {
        var acumulado = Fator(nivel);
        while (acumulado is { } atual && Olhar() is '*' or '/')
        {
            var operador = _texto[_posicao++];
            acumulado = Fator(nivel) is { } fator ? MultiplicarOuDividir(atual, operador, fator) : null;
        }

        return acumulado;
    }

    private static DecimalExato SomarOuSubtrair(DecimalExato atual, char operador, DecimalExato parcela) =>
        operador == '+' ? atual + parcela : atual - parcela;

    private static DecimalExato? MultiplicarOuDividir(DecimalExato atual, char operador, DecimalExato fator)
    {
        if (operador == '*')
        {
            return atual * fator;
        }

        return fator.Sinal == 0 ? null : atual / fator;
    }

    private DecimalExato? Fator(int nivel)
    {
        if (nivel >= ProfundidadeMaxima || Olhar() is not { } primeiro)
        {
            return null;
        }

        if (primeiro == '-')
        {
            _posicao++;
            return Fator(nivel + 1) is { } negado ? DecimalExato.Zero - negado : null;
        }

        if (primeiro == '(')
        {
            _posicao++;
            var interno = Soma(nivel + 1);
            if (Olhar() != ')')
            {
                return null;
            }

            _posicao++;
            return interno;
        }

        var inicio = _posicao;
        while (_posicao < _texto.Length
            && (char.IsAsciiLetterOrDigit(_texto[_posicao]) || _texto[_posicao] is '.' or '_'))
        {
            _posicao++;
        }

        var palavra = _texto[inicio.._posicao];
        return char.IsAsciiDigit(primeiro) ? Numero(palavra) : _variavel(palavra);
    }

    private static DecimalExato? Numero(string palavra) =>
        palavra.AsSpan().IndexOfAny('e', 'E') < 0
        && palavra[^1] != '.'
        && DecimalExato.TentarLer(palavra, out var numero)
            ? numero
            : null;
}
