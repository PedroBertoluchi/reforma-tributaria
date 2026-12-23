using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed partial class BaseDeDados
{
    private static readonly Dictionary<string, string> Chaves = new(StringComparer.Ordinal)
    {
        ["aliquotasAdRem"] = "id",
        ["aliquotasAdRemProduto"] = "ncm",
        ["aliquotasAdValorem"] = "id",
        ["aliquotasAdValoremProduto"] = "ncm",
        ["aliquotasAdValoremServico"] = "nbs",
        ["aliquotasPadrao"] = "referencia",
        ["aliquotasReferencia"] = "tributo",
        ["classificacoes"] = "codigo",
        ["excecoesNcmAplicavel"] = "vinculo",
        ["excecoesNbsAplicavel"] = "vinculo",
        ["fundamentacoes"] = "classificacao",
        ["municipios"] = "codigo",
        ["nbs"] = "codigo",
        ["nbsAplicavel"] = "classificacao",
        ["ncm"] = "codigo",
        ["ncmAplicavel"] = "classificacao",
        ["percentuaisReducao"] = "classificacao",
        ["situacoesTributarias"] = "id",
        ["tiposDfe"] = "tipo",
        ["tiposDfeClassificacoes"] = "classificacao",
        ["tratamentos"] = "id",
        ["tratamentosClassificacoes"] = "classificacao",
        ["tributos"] = "id",
        ["tributosSituacoes"] = "tributo",
        ["ufs"] = "sigla",
    };

    private sealed record Tabela(List<Linha> Linhas, Dictionary<string, List<Linha>> Indice);

    private readonly Dictionary<string, Tabela> _tabelas = new(StringComparer.Ordinal);

    public BaseDeDados(string json)
    {
        using var documento = JsonDocument.Parse(json);
        Raiz = documento.RootElement.Clone();
        foreach (var tabela in Raiz.GetProperty("tabelas").EnumerateObject())
        {
            _tabelas[tabela.Name] = LerTabela(tabela.Name, tabela.Value);
        }

        _erros = new Lazy<Erros>(LerErros);
    }

    public JsonElement Raiz { get; }

    public IReadOnlyList<Linha> Todas(string tabela) => _tabelas.TryGetValue(tabela, out var t) ? t.Linhas : [];

    public IReadOnlyList<Linha> Por(string tabela, string valor) =>
        _tabelas.TryGetValue(tabela, out var t) && t.Indice.TryGetValue(valor, out var lista) ? lista : [];

    public Linha? Primeira(string tabela, string valor) => Por(tabela, valor) is [var primeira, ..] ? primeira : null;

    public Linha? Vigente(string tabela, string chave, string data)
    {
        foreach (var l in Por(tabela, chave))
        {
            if (l.Vigente(data))
            {
                return l;
            }
        }

        return null;
    }

    private static string Celula(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.String => v.GetString()!,
        JsonValueKind.Null => "",
        _ => v.GetRawText(),
    };

    private static Tabela LerTabela(string nome, JsonElement tabela)
    {
        var colunas = tabela.GetProperty("colunas").EnumerateArray()
            .Select((c, i) => (Nome: c.GetString()!, Indice: i))
            .ToDictionary(c => c.Nome, c => c.Indice, StringComparer.Ordinal);
        var linhas = tabela.GetProperty("linhas").EnumerateArray()
            .Select(l => new Linha(colunas, l.EnumerateArray().Select(Celula).ToArray()))
            .ToList();
        var indice = new Dictionary<string, List<Linha>>(StringComparer.Ordinal);
        if (Chaves.TryGetValue(nome, out var coluna))
        {
            foreach (var linha in linhas)
            {
                var chave = linha.S(coluna);
                if (!indice.TryGetValue(chave, out var lista))
                {
                    indice[chave] = lista = [];
                }

                lista.Add(linha);
            }
        }

        return new Tabela(linhas, indice);
    }
}
