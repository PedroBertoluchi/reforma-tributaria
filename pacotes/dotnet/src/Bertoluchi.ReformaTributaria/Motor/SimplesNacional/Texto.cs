using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class Texto
{
    public static string? Informado(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto;

    public static string? Aparado(string? texto) => Informado(texto) is { } informado ? Aparar(informado) : null;

    public static string Aparar(string texto)
    {
        var inicio = 0;
        var fim = texto.Length;
        while (inicio < fim && texto[inicio] <= ' ')
        {
            inicio++;
        }

        while (fim > inicio && texto[fim - 1] <= ' ')
        {
            fim--;
        }

        return texto[inicio..fim];
    }

    public static int? Inteiro(string texto) =>
        int.TryParse(Aparar(texto), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var valor)
            ? valor
            : null;

    public static int? InteiroInformado(string? texto) =>
        Informado(texto) is { } informado ? Inteiro(informado) : null;

    public static string DoNumero(int valor) => valor.ToString(CultureInfo.InvariantCulture);

    public static string OuNulo(string? texto) => texto ?? "null";

    public static string OuNulo(int? valor) => valor is { } presente ? DoNumero(presente) : "null";
}
