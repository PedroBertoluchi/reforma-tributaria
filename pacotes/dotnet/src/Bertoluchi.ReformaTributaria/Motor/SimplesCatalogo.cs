using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed class SimplesCatalogo
{
    private const string Url = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

    private static readonly Lazy<SimplesCatalogo> Lido = new(() => new SimplesCatalogo(new BaseDeDados(Recurso.Ler("simples.json"))));

    private SimplesCatalogo(BaseDeDados dados) => Dados = dados;

    public static SimplesCatalogo Embutido => Lido.Value;

    public BaseDeDados Dados { get; }

    public IEnumerable<Linha> Vigentes(string tabela, string data) => Dados.Todas(tabela).Where(l => l.Vigente(data));

    public static Linha? Recente(IEnumerable<Linha> linhas)
    {
        Linha? escolhida = null;
        foreach (var linha in linhas)
        {
            if (escolhida is null || string.CompareOrdinal(linha.S("inicio"), escolhida.S("inicio")) > 0)
            {
                escolhida = linha;
            }
        }

        return escolhida;
    }

    private string Enumerado(string enumeracao, string chave, string valor, string campo)
    {
        var itens = Dados.Raiz.GetProperty("regras").GetProperty("enumeracoes").GetProperty(enumeracao);
        foreach (var item in itens.EnumerateArray())
        {
            if (item.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() == valor)
            {
                return item.TryGetProperty(campo, out var c) && c.ValueKind == JsonValueKind.String ? c.GetString()! : "";
            }
        }

        return "";
    }

    public JsonObject Erro(string codigo, string ponteiro, string detalhe) => new()
    {
        ["type"] = Url + codigo,
        ["title"] = Enumerado("CodigoValidacaoSimples", "code", codigo, "titulo"),
        ["code"] = codigo,
        ["pointer"] = ponteiro,
        ["detail"] = detalhe,
    };

    public JsonObject Motivo(string nome, params string[] argumentos)
    {
        var partes = Enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase").Split("%s");
        var descricao = partes[0];
        for (var i = 1; i < partes.Length; i++)
        {
            descricao += (i <= argumentos.Length ? argumentos[i - 1] : "null") + partes[i];
        }

        return new JsonObject { ["codigo"] = nome, ["descricao"] = descricao };
    }
}
