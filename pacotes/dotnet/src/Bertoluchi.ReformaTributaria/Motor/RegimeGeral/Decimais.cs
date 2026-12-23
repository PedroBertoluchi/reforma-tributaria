using System.Numerics;
using System.Text;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class Decimais
{
    public static DecimalExato Um => new(BigInteger.One, 0);

    public static DecimalExato Inteiro(long valor) => new(valor, 0);

    public static DecimalExato Fracao(this DecimalExato v) => v.MoverPontoEsquerda(2);

    public static DecimalExato Percentual(this DecimalExato v) => v.MoverPontoDireita(2);

    public static DecimalExato Fiscal(this DecimalExato v) => v.ComEscala(2);

    public static DecimalExato Publicar(this DecimalExato v) => v.Percentual().ComEscala(4).Fracao();

    public static bool Igual(this DecimalExato v, DecimalExato outro) => v.CompareTo(outro) == 0;

    public static DecimalExato Enxuto(this DecimalExato v)
    {
        if (v.Valor.IsZero)
        {
            return default;
        }

        var valor = v.Valor;
        var escala = v.Escala;
        while ((valor % 10).IsZero)
        {
            valor /= 10;
            escala--;
        }

        return new DecimalExato(valor, escala);
    }

    public static string Brasileiro(this DecimalExato v, int minimo, int maximo)
    {
        var r = v.ComEscala(maximo).Enxuto();
        if (r.Escala < minimo)
        {
            r = r.ComEscala(minimo);
        }

        var texto = r.TextoSimples();
        var inicio = texto.StartsWith('-') ? 1 : 0;
        var ponto = texto.IndexOf('.', StringComparison.Ordinal);
        var fim = ponto < 0 ? texto.Length : ponto;
        var saida = new StringBuilder(texto[..inicio]);
        for (var i = inicio; i < fim; i++)
        {
            if (i > inicio && (fim - i) % 3 == 0)
            {
                saida.Append('.');
            }

            saida.Append(texto[i]);
        }

        if (ponto >= 0)
        {
            saida.Append(',').Append(texto.AsSpan(ponto + 1));
        }

        return saida.ToString();
    }
}
