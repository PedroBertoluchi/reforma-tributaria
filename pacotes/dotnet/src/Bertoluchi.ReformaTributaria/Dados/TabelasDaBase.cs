using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal delegate Func<JsonElement[], T> Leitor<T>(Cabecalho cabecalho);

internal sealed class TabelasDaBase(JsonElement raiz)
{
    private readonly JsonElement _tabelas = DocumentoDaBase.Membro(raiz, "tabelas", JsonValueKind.Object);

    public IReadOnlyList<T> Linhas<T>(string nome, Leitor<T> leitor)
    {
        if (!_tabelas.TryGetProperty(nome, out var tabela))
        {
            throw BaseInvalida.NaTabela(nome, "está ausente");
        }

        var colunas = DocumentoDaBase.Membro(tabela, "colunas", JsonValueKind.Array).EnumerateArray()
            .Select(coluna => coluna.ToString())
            .ToArray();
        var ler = leitor(new Cabecalho(nome, colunas));
        return DocumentoDaBase.Membro(tabela, "linhas", JsonValueKind.Array).EnumerateArray()
            .Select(linha => ler(Celulas(nome, colunas, linha)))
            .ToList();
    }

    public Tabela<T> Indexada<T>(string nome, Leitor<T> leitor, Func<T, string> chave)
        where T : class => new(Linhas(nome, leitor), chave);

    private static JsonElement[] Celulas(string nome, string[] colunas, JsonElement linha)
    {
        if (linha.ValueKind != JsonValueKind.Array)
        {
            throw BaseInvalida.NaTabela(nome, "tem linha que não é uma lista");
        }

        var celulas = linha.EnumerateArray().ToArray();
        if (celulas.Length < colunas.Length)
        {
            throw BaseInvalida.NaTabela(nome, $"tem linha sem a coluna {colunas[celulas.Length]}");
        }

        return celulas.Length == colunas.Length
            ? celulas
            : throw BaseInvalida.NaTabela(nome, $"tem linha com valor depois da coluna {colunas[^1]}");
    }
}
