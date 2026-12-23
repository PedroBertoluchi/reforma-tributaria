using System.Numerics;
using System.Text;

namespace Bertoluchi.ReformaTributaria;

internal static class ConsultaFormato
{
    private static DecimalExato Enxugar(DecimalExato v, int minimo)
    {
        var valor = v.Valor;
        var escala = v.Escala;
        while (escala > minimo && (valor % 10).IsZero)
        {
            valor /= 10;
            escala--;
        }

        return new DecimalExato(valor, escala);
    }

    public static string Moeda(DecimalExato v) => v.ComEscala(2).TextoSimples();

    public static string Aliquota(DecimalExato v) => Enxugar(v.ComEscala(4), 2).TextoSimples();

    public static string Brasileiro(DecimalExato v, int minimo, int maximo)
    {
        var arredondado = Enxugar(v.ComEscala(maximo), minimo);
        var texto = new DecimalExato(BigInteger.Abs(arredondado.Valor), arredondado.Escala).TextoSimples();
        var ponto = texto.IndexOf('.', StringComparison.Ordinal);
        var inteiro = ponto < 0 ? texto : texto[..ponto];
        var agrupado = new StringBuilder(arredondado.Valor.Sign < 0 ? "-" : "");
        for (var i = 0; i < inteiro.Length; i++)
        {
            if (i > 0 && (inteiro.Length - i) % 3 == 0)
            {
                agrupado.Append('.');
            }

            agrupado.Append(inteiro[i]);
        }

        if (ponto >= 0)
        {
            agrupado.Append(',').Append(texto, ponto + 1, texto.Length - ponto - 1);
        }

        return agrupado.ToString();
    }
}
