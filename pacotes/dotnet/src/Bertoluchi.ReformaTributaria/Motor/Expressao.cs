using System.Runtime.CompilerServices;

[assembly: InternalsVisibleTo("Bertoluchi.ReformaTributaria.Testes")]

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
        var v = Produto(nivel);
        while (v is { } atual && Olhar() is '+' or '-')
        {
            var operador = _texto[_posicao++];
            v = Produto(nivel) is not { } d ? null : operador == '+' ? atual + d : atual - d;
        }

        return v;
    }

    private DecimalExato? Produto(int nivel)
    {
        var v = Fator(nivel);
        while (v is { } atual && Olhar() is '*' or '/')
        {
            var operador = _texto[_posicao++];
            v = Fator(nivel) is not { } d ? null
                : operador == '*' ? atual * d
                : d.Sinal == 0 ? null
                : atual / d;
        }

        return v;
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
        while (_posicao < _texto.Length && (char.IsAsciiLetterOrDigit(_texto[_posicao]) || _texto[_posicao] is '.' or '_'))
        {
            _posicao++;
        }

        var palavra = _texto[inicio.._posicao];
        return char.IsAsciiDigit(primeiro) ? Numero(palavra) : _variavel(palavra);
    }

    private static DecimalExato? Numero(string palavra) =>
        palavra.AsSpan().IndexOfAny('e', 'E') < 0 && palavra[^1] != '.' && DecimalExato.TentarLer(palavra, out var n) ? n : null;
}
