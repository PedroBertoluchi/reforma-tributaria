namespace Bertoluchi.ReformaTributaria;

internal static class Vigencia
{
    public const int AnoDoFimDoPisCofins = 2027;
    public const int AnoDoFimDoIcmsIss = 2033;
    private const string InicioDaCobranca = "2027";

    public static bool Contem(string? inicio, string? fim, string dia) =>
        string.CompareOrdinal(inicio, dia) <= 0 && (string.IsNullOrEmpty(fim) || string.CompareOrdinal(fim, dia) >= 0);

    public static bool AntesDaCobranca(string data) => string.CompareOrdinal(data, InicioDaCobranca) < 0;
}
