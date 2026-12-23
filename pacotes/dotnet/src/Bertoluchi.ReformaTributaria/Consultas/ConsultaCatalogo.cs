using System.Globalization;
using System.Text;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria;

internal sealed class ConsultaCatalogo
{
    private static readonly Lazy<ConsultaCatalogo> Lido = new(() => new ConsultaCatalogo(Recurso.Ler("catalogo.json")));

    private readonly Dictionary<int, string> _municipios;
    private readonly Dictionary<string, string> _classificacoes;
    private readonly Dictionary<string, string> _situacoes;
    private readonly Lazy<ItemIndexado[]> _indiceNcm;
    private readonly Lazy<ItemIndexado[]> _indiceNbs;

    private ConsultaCatalogo(string json)
    {
        using var documento = JsonDocument.Parse(json);
        var raiz = documento.RootElement;
        _municipios = Linhas(raiz, "municipios", "codigo", "nome")
            .ToDictionary(linha => int.Parse(linha.Chave, CultureInfo.InvariantCulture), linha => linha.Texto);
        _classificacoes = PorChave(Linhas(raiz, "classificacoes", "id", "descricao"));
        _situacoes = PorChave(Linhas(raiz, "situacoesTributarias", "id", "descricao"));
        var ncm = Linhas(raiz, "ncm", "codigo", "descricao").ToArray();
        var nbs = Linhas(raiz, "nbs", "codigo", "descricao").ToArray();
        _indiceNcm = new(() => Indexar(ncm));
        _indiceNbs = new(() => Indexar(nbs));
    }

    private sealed record LinhaDoCatalogo(string Chave, string Texto);

    private sealed record ItemIndexado(string Codigo, string Descricao, string[] Caminho, string Pesquisavel);

    public static ConsultaCatalogo Embutido => Lido.Value;

    public string NomeDoMunicipio(int codigo) => _municipios.GetValueOrDefault(codigo, "");

    public string DescricaoDaClassificacao(string id) => _classificacoes.GetValueOrDefault(id, "");

    public string DescricaoDaSituacao(string id) => _situacoes.GetValueOrDefault(id, "");

    public IEnumerable<ItemDeCatalogo> Buscar(TipoDeNomenclatura tipo, string consulta)
    {
        var pedido = consulta[..Math.Min(consulta.Length, 200)].Trim();
        var normalizado = Normalizar(pedido);
        var termos = normalizado.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (termos.Length == 0)
        {
            return [];
        }

        var numerico = pedido.All(caractere => caractere is (>= '0' and <= '9') or '.' || char.IsWhiteSpace(caractere));
        var digitos = numerico ? string.Concat(pedido.Where(char.IsAsciiDigit)) : "";
        var indice = tipo == TipoDeNomenclatura.Ncm ? _indiceNcm.Value : _indiceNbs.Value;
        return indice
            .Where(item => digitos.Length > 0
                ? item.Codigo.StartsWith(digitos, StringComparison.Ordinal)
                : termos.All(termo => item.Pesquisavel.Contains(termo, StringComparison.Ordinal)))
            .Select(item => new ItemDeCatalogo(
                item.Codigo, item.Descricao, Array.AsReadOnly((string[])item.Caminho.Clone())));
    }

    public static string ChaveDeOrdem(string nome)
    {
        var chave = new StringBuilder();
        foreach (var caractere in Normalizar(nome))
        {
            chave.Append(caractere switch { ' ' => '0', '-' => '1', '\'' => '2', _ => '3' }).Append(caractere);
        }

        return chave.ToString();
    }

    private static string Normalizar(string texto)
    {
        var saida = new StringBuilder(texto.Length);
        foreach (var original in texto)
        {
            var caractere = char.ToLowerInvariant(original);
            if (caractere is >= '\u0300' and <= '\u036f')
            {
                continue;
            }

            saida.Append(caractere switch
            {
                'á' or 'à' or 'â' or 'ã' or 'ä' or 'å' => 'a',
                'é' or 'è' or 'ê' or 'ë' or 'ẽ' => 'e',
                'í' or 'ì' or 'î' or 'ï' => 'i',
                'ó' or 'ò' or 'ô' or 'õ' or 'ö' => 'o',
                'ú' or 'ù' or 'û' or 'ü' => 'u',
                'ç' => 'c',
                'ñ' => 'n',
                'ý' or 'ÿ' => 'y',
                _ => caractere,
            });
        }

        return saida.ToString();
    }

    private static Dictionary<string, string> PorChave(IEnumerable<LinhaDoCatalogo> linhas) =>
        linhas.ToDictionary(linha => linha.Chave, linha => linha.Texto, StringComparer.Ordinal);

    private static IEnumerable<LinhaDoCatalogo> Linhas(JsonElement raiz, string tabela, string chave, string texto)
    {
        var objeto = raiz.GetProperty(tabela);
        var colunas = objeto.GetProperty("colunas").EnumerateArray().Select(coluna => coluna.ToString()).ToList();
        var daChave = colunas.IndexOf(chave);
        var doTexto = colunas.IndexOf(texto);
        static string Celula(JsonElement valor) =>
            valor.ValueKind == JsonValueKind.String ? valor.GetString()! : valor.GetRawText();
        foreach (var linha in objeto.GetProperty("linhas").EnumerateArray())
        {
            yield return new LinhaDoCatalogo(Celula(linha[daChave]), Celula(linha[doTexto]));
        }
    }

    private static ItemIndexado[] Indexar(LinhaDoCatalogo[] linhas)
    {
        var descricoes = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var linha in linhas)
        {
            descricoes[linha.Chave] = linha.Texto;
        }

        return linhas
            .Select(linha =>
            {
                var caminho = Enumerable.Range(1, linha.Chave.Length)
                    .Select(tamanho => descricoes.GetValueOrDefault(linha.Chave[..tamanho]))
                    .OfType<string>()
                    .ToArray();
                var pesquisavel = Normalizar(string.Join(' ', caminho));
                return new ItemIndexado(linha.Chave, linha.Texto, caminho, pesquisavel);
            })
            .OrderBy(item => item.Codigo, StringComparer.Ordinal)
            .ToArray();
    }
}

public sealed partial class Calculadora
{
    /// <summary>Busca NCM por palavras da descrição ou pelo começo do código.</summary>
    /// <param name="consulta">Palavras ou dígitos iniciais.</param>
    /// <param name="data">Quando informada, ficam só os códigos vigentes nesse dia.</param>
    public IReadOnlyList<ItemDeCatalogo> BuscarNcm(string consulta, DateOnly? data = null) =>
        Buscar(TipoDeNomenclatura.Ncm, consulta, data);

    /// <summary>Busca NBS por palavras da descrição ou pelo começo do código.</summary>
    /// <param name="consulta">Palavras ou dígitos iniciais.</param>
    /// <param name="data">Quando informada, ficam só os códigos vigentes nesse dia.</param>
    public IReadOnlyList<ItemDeCatalogo> BuscarNbs(string consulta, DateOnly? data = null) =>
        Buscar(TipoDeNomenclatura.Nbs, consulta, data);

    private List<ItemDeCatalogo> Buscar(TipoDeNomenclatura tipo, string consulta, DateOnly? data)
    {
        ArgumentNullException.ThrowIfNull(consulta);
        var achados = ConsultaCatalogo.Embutido.Buscar(tipo, consulta);
        if (data is { } dataDaConsulta)
        {
            var dia = DataIso.Texto(dataDaConsulta);
            var codigos = tipo.Codigos(Tabelas);
            achados = achados.Where(item => codigos.Vigente(item.Codigo, dia) is not null);
        }

        return achados.ToList();
    }
}
