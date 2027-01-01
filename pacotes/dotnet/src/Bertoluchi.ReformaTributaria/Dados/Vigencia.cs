namespace Bertoluchi.ReformaTributaria;

internal static class Vigencia
{
    public const int AnoDoFimDoPisCofins = 2027;
    public const int AnoDoFimDoIcmsIss = 2033;
    private const string InicioDaCobranca = "2027";
    private const string InicioDasAliquotasNominais = "2028";
    private const string InicioDaRedistribuicaoDaCompra = "2027-03-01";

    public static bool Contem(string? inicio, string? fim, string dia) =>
        string.CompareOrdinal(inicio, dia) <= 0 && (string.IsNullOrEmpty(fim) || string.CompareOrdinal(fim, dia) >= 0);

    public static bool AntesDaCobranca(string data) => string.CompareOrdinal(data, InicioDaCobranca) < 0;

    public static bool AntesDasAliquotasNominais(string data) =>
        string.CompareOrdinal(data, InicioDasAliquotasNominais) < 0;

    public static bool AntesDaRedistribuicaoDaCompra(string data) =>
        string.CompareOrdinal(data, InicioDaRedistribuicaoDaCompra) < 0;
}
