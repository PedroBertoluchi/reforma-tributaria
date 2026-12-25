using System.Globalization;
using System.Numerics;

namespace Bertoluchi.ReformaTributaria;

internal static class FormatoFiscal
{
    private static readonly NumberFormatInfo MilharComPonto = new() { NumberGroupSeparator = "." };

    public static DecimalExato Enxuto(this DecimalExato numero, int escalaMinima = 0)
    {
        var valor = numero.Valor;
        var escala = numero.Escala;
        while (escala > escalaMinima && (valor % 10).IsZero)
        {
            valor /= 10;
            escala--;
        }

        return new DecimalExato(valor, escala);
    }

    public static DecimalExato EmMoeda(this DecimalExato valor) => valor.ComEscala(2);

    public static DecimalExato EmAliquota(this DecimalExato aliquota) => aliquota.ComEscala(4).Enxuto(2);

    public static DecimalExato EmQuantidade(this DecimalExato quantidade) =>
        quantidade.ComEscala(quantidade.Enxuto().Escala <= 0 ? 0 : 4);

    public static string Brasileiro(this DecimalExato numero, int minimo, int maximo)
    {
        var arredondado = numero.ComEscala(maximo).Enxuto(minimo);
        var partes = new DecimalExato(BigInteger.Abs(arredondado.Valor), arredondado.Escala).TextoSimples().Split('.');
        var sinal = arredondado.Valor.Sign < 0 ? "-" : "";
        var inteiro = BigInteger.Parse(partes[0], CultureInfo.InvariantCulture).ToString("N0", MilharComPonto);
        return partes.Length == 1 ? sinal + inteiro : $"{sinal}{inteiro},{partes[1]}";
    }
}
