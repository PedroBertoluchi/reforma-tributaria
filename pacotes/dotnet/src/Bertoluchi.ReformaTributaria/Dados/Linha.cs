namespace Bertoluchi.ReformaTributaria;

internal sealed class Linha(Dictionary<string, int> colunas, string[] valores)
{
    public string S(string coluna) => colunas.TryGetValue(coluna, out var i) && i < valores.Length ? valores[i] : "";

    public bool B(string coluna) => S(coluna) == "true";

    public DecimalExato? D(string coluna) => DecimalExato.TentarLer(S(coluna), out var v) ? v : null;

    public bool Vigente(string data)
    {
        var fim = S("fim");
        return string.CompareOrdinal(S("inicio"), data) <= 0 && (fim.Length == 0 || string.CompareOrdinal(fim, data) >= 0);
    }
}
