namespace Bertoluchi.ReformaTributaria;

internal sealed class Tabela<T>(IReadOnlyList<T> linhas, Func<T, string> chave)
    where T : class
{
    private readonly ILookup<string, T> _porChave = linhas.ToLookup(chave, StringComparer.Ordinal);

    public IReadOnlyList<T> Todas => linhas;

    public IEnumerable<T> Por(string valor) => _porChave[valor];

    public T? Primeira(string valor) => _porChave[valor].FirstOrDefault();
}

internal static class BuscaPorVigencia
{
    public static T? Vigente<T>(this Tabela<T> tabela, string chave, string data)
        where T : LinhaVigente => tabela.Por(chave).FirstOrDefault(linha => linha.Vigente(data));

    public static IEnumerable<T> Vigentes<T>(this IEnumerable<T> linhas, string data)
        where T : LinhaVigente => linhas.Where(linha => linha.Vigente(data));
}
