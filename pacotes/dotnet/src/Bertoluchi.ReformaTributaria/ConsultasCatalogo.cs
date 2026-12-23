using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed class ConsultaCatalogo
{
    private static readonly Lazy<ConsultaCatalogo> Lido = new(() => new ConsultaCatalogo(Recurso.Ler("catalogo.json")));

    private readonly Dictionary<int, string> _municipios;
    private readonly Dictionary<string, string> _classificacoes;
    private readonly Dictionary<string, string> _situacoes;
    private readonly (string Codigo, string Descricao)[] _ncm;
    private readonly (string Codigo, string Descricao)[] _nbs;
    private readonly Lazy<Entrada[]> _indiceNcm;
    private readonly Lazy<Entrada[]> _indiceNbs;

    private ConsultaCatalogo(string json)
    {
        using var documento = JsonDocument.Parse(json);
        var raiz = documento.RootElement;
        _municipios = Linhas(raiz, "municipios", "codigo", "nome")
            .ToDictionary(l => int.Parse(l.Chave, CultureInfo.InvariantCulture), l => l.Valor);
        _classificacoes = Linhas(raiz, "classificacoes", "id", "descricao").ToDictionary(l => l.Chave, l => l.Valor, StringComparer.Ordinal);
        _situacoes = Linhas(raiz, "situacoesTributarias", "id", "descricao").ToDictionary(l => l.Chave, l => l.Valor, StringComparer.Ordinal);
        _ncm = Linhas(raiz, "ncm", "codigo", "descricao").ToArray();
        _nbs = Linhas(raiz, "nbs", "codigo", "descricao").ToArray();
        _indiceNcm = new(() => Indexar(_ncm));
        _indiceNbs = new(() => Indexar(_nbs));
    }

    private sealed record Entrada(string Codigo, string Descricao, string[] Caminho, string Texto);

    public static ConsultaCatalogo Embutido => Lido.Value;

    public string NomeDoMunicipio(int codigo) => _municipios.GetValueOrDefault(codigo, "");

    public string DescricaoDaClassificacao(string id) => _classificacoes.GetValueOrDefault(id, "");

    public string DescricaoDaSituacao(string id) => _situacoes.GetValueOrDefault(id, "");

    public IEnumerable<ItemDeCatalogo> Buscar(string tabela, string consulta)
    {
        var pedido = consulta[..Math.Min(consulta.Length, 200)].Trim();
        var normalizado = Normalizar(pedido);
        var termos = normalizado.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (termos.Length == 0)
        {
            return [];
        }

        var numerico = pedido.All(c => c is (>= '0' and <= '9') or '.' || char.IsWhiteSpace(c));
        var digitos = numerico ? string.Concat(pedido.Where(char.IsAsciiDigit)) : "";
        var indice = tabela == "ncm" ? _indiceNcm.Value : _indiceNbs.Value;
        return indice
            .Where(e => digitos.Length > 0
                ? e.Codigo.StartsWith(digitos, StringComparison.Ordinal)
                : termos.All(t => e.Texto.Contains(t, StringComparison.Ordinal)))
            .Select(e => new ItemDeCatalogo(e.Codigo, e.Descricao, Array.AsReadOnly((string[])e.Caminho.Clone())));
    }

    public static string ChaveDeOrdem(string nome)
    {
        var chave = new StringBuilder();
        foreach (var c in Normalizar(nome))
        {
            chave.Append(c switch { ' ' => '0', '-' => '1', '\'' => '2', _ => '3' }).Append(c);
        }

        return chave.ToString();
    }

    private static string Normalizar(string texto)
    {
        var saida = new StringBuilder(texto.Length);
        foreach (var original in texto)
        {
            var c = char.ToLowerInvariant(original);
            if (c is >= '\u0300' and <= '\u036f')
            {
                continue;
            }

            saida.Append(c switch
            {
                'á' or 'à' or 'â' or 'ã' or 'ä' or 'å' => 'a',
                'é' or 'è' or 'ê' or 'ë' or 'ẽ' => 'e',
                'í' or 'ì' or 'î' or 'ï' => 'i',
                'ó' or 'ò' or 'ô' or 'õ' or 'ö' => 'o',
                'ú' or 'ù' or 'û' or 'ü' => 'u',
                'ç' => 'c',
                'ñ' => 'n',
                'ý' or 'ÿ' => 'y',
                _ => c,
            });
        }

        return saida.ToString();
    }

    private static IEnumerable<(string Chave, string Valor)> Linhas(JsonElement raiz, string tabela, string chave, string valor)
    {
        var t = raiz.GetProperty(tabela);
        var colunas = t.GetProperty("colunas").EnumerateArray().Select(c => c.GetString()!).ToList();
        var (i, j) = (colunas.IndexOf(chave), colunas.IndexOf(valor));
        static string Texto(JsonElement v) => v.ValueKind == JsonValueKind.String ? v.GetString()! : v.GetRawText();
        foreach (var l in t.GetProperty("linhas").EnumerateArray())
        {
            yield return (Texto(l[i]), Texto(l[j]));
        }
    }

    private static Entrada[] Indexar((string Codigo, string Descricao)[] linhas)
    {
        var descricoes = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var (codigo, descricao) in linhas)
        {
            descricoes[codigo] = descricao;
        }

        return linhas
            .Select(l =>
            {
                var caminho = Enumerable.Range(1, l.Codigo.Length)
                    .Select(n => descricoes.GetValueOrDefault(l.Codigo[..n]))
                    .OfType<string>()
                    .ToArray();
                return new Entrada(l.Codigo, l.Descricao, caminho, Normalizar(string.Join(' ', caminho)));
            })
            .OrderBy(e => e.Codigo, StringComparer.Ordinal)
            .ToArray();
    }
}

public sealed partial class Calculadora
{
    /// <summary>Busca NCM por texto ou código.</summary>
    /// <param name="consulta">Texto ou código.</param>
    /// <param name="data">Só o que vale na data.</param>
    public IReadOnlyList<ItemDeCatalogo> BuscarNcm(string consulta, DateOnly? data = null) => Buscar("ncm", consulta, data);

    /// <summary>Busca NBS por texto ou código.</summary>
    /// <param name="consulta">Texto ou código.</param>
    /// <param name="data">Só o que vale na data.</param>
    public IReadOnlyList<ItemDeCatalogo> BuscarNbs(string consulta, DateOnly? data = null) => Buscar("nbs", consulta, data);

    private List<ItemDeCatalogo> Buscar(string tabela, string consulta, DateOnly? data)
    {
        ArgumentNullException.ThrowIfNull(consulta);
        var achados = ConsultaCatalogo.Embutido.Buscar(tabela, consulta);
        if (data is { } d)
        {
            var dia = ConsultaData.Texto(d);
            var tabelas = Tabelas;
            achados = achados.Where(e => tabelas.Por(tabela, e.Codigo).Any(l => l.Vigente(dia)));
        }

        return achados.ToList();
    }
}
