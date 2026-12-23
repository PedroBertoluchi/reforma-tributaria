using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class Catalogo
{
    private const string Url = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

    private static readonly Lazy<Catalogo> Lido =
        new(() => new Catalogo(new BaseDoSimples(Recurso.Ler("simples.json"))));

    private Catalogo(BaseDoSimples tabelas) => Tabelas = tabelas;

    public static Catalogo Embutido => Lido.Value;

    public BaseDoSimples Tabelas { get; }

    public static T? Recente<T>(IEnumerable<T> candidatas)
        where T : LinhaVigente =>
        candidatas.MaxBy(candidata => candidata.Periodo.Inicio, StringComparer.Ordinal);

    public Violacao Erro(string codigo, string ponteiro, string detalhe) => new()
    {
        Type = Url + codigo,
        Title = Enumerado("CodigoValidacaoSimples", "code", codigo, "titulo"),
        Code = codigo,
        Pointer = ponteiro,
        Detail = detalhe,
    };

    public MotivoDoEstado Motivo(string nome, params string[] argumentos)
    {
        var partes = Enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase").Split("%s");
        var descricao = partes[0];
        for (var i = 1; i < partes.Length; i++)
        {
            descricao += (i <= argumentos.Length ? argumentos[i - 1] : "null") + partes[i];
        }

        return new MotivoDoEstado { Codigo = nome, Descricao = descricao };
    }

    private string Enumerado(string enumeracao, string chave, string valor, string campo)
    {
        var itens = Tabelas.Enumeracoes.GetProperty(enumeracao);
        foreach (var item in itens.EnumerateArray())
        {
            if (item.TryGetProperty(chave, out var lido)
                && lido.ValueKind == JsonValueKind.String
                && lido.GetString() == valor)
            {
                return item.TryGetProperty(campo, out var achado) && achado.ValueKind == JsonValueKind.String
                    ? achado.GetString()!
                    : "";
            }
        }

        return "";
    }
}
