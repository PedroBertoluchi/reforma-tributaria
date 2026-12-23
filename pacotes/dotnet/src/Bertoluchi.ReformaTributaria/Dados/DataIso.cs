using System.Globalization;

namespace Bertoluchi.ReformaTributaria;

internal static class DataIso
{
    private const string Formato = "yyyy-MM-dd";

    public static bool Valida(string texto) =>
        DateOnly.TryParseExact(texto, Formato, CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    public static string Texto(DateOnly data) => data.ToString(Formato, CultureInfo.InvariantCulture);

    public static DateOnly Ler(string texto) => DateOnly.ParseExact(texto, Formato, CultureInfo.InvariantCulture);

    public static DateOnly? Opcional(string? texto) => texto is null ? null : Ler(texto);
}
