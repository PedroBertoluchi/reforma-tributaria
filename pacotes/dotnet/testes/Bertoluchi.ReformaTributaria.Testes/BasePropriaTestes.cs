using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Testes;

public class BasePropriaTestes
{
    private static JsonNode Embutida()
    {
        using var fluxo = typeof(Calculadora).Assembly.GetManifestResourceStream("nucleo.json")!;
        return JsonNode.Parse(fluxo)!;
    }

    private static string Recusa(Action<JsonNode> alterar)
    {
        var nucleo = Embutida();
        alterar(nucleo);
        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora(nucleo.ToJsonString()));
        Assert.Equal(500, erro.Status);
        return erro.Message;
    }

    private static int Posicao(JsonNode nucleo, string tabela, string coluna) =>
        nucleo["tabelas"]![tabela]!["colunas"]!.AsArray().Select(nome => (string)nome!).ToList().IndexOf(coluna);

    private static void Renomear(JsonNode nucleo, string tabela, string coluna) =>
        nucleo["tabelas"]![tabela]!["colunas"]![Posicao(nucleo, tabela, coluna)] = coluna + "Antiga";

    private static void Trocar(JsonNode nucleo, string tabela, string coluna, string valor) =>
        nucleo["tabelas"]![tabela]!["linhas"]![0]![Posicao(nucleo, tabela, coluna)] = valor;

    [Theory]
    [InlineData("tratamentos", "possuiPercentualReducao")]
    [InlineData("situacoesTributarias", "gIBSCBS")]
    public void Coluna_renomeada_e_recusada(string tabela, string coluna) =>
        Assert.Equal(
            $"Base de dados inválida: a tabela {tabela} não tem a coluna {coluna}",
            Recusa(nucleo => Renomear(nucleo, tabela, coluna)));

    [Fact]
    public void Tabela_ausente_e_recusada() =>
        Assert.Equal(
            "Base de dados inválida: a tabela ncm está ausente",
            Recusa(nucleo => nucleo["tabelas"]!.AsObject().Remove("ncm")));

    [Fact]
    public void Linha_curta_e_recusada() =>
        Assert.Equal(
            "Base de dados inválida: a tabela ncm tem linha sem a coluna fim",
            Recusa(nucleo =>
            {
                var linha = nucleo["tabelas"]!["ncm"]!["linhas"]![0]!.AsArray();
                linha.RemoveAt(linha.Count - 1);
            }));

    [Fact]
    public void Valor_de_tipo_errado_e_recusado() =>
        Assert.Equal(
            "Base de dados inválida: a tabela percentuaisReducao tem valor de tipo errado na coluna valor",
            Recusa(nucleo => nucleo["tabelas"]!["percentuaisReducao"]!["linhas"]![0]![3] = null));

    [Theory]
    [InlineData("inicio", "2000-01-01T00:00:00")]
    [InlineData("inicio", "")]
    [InlineData("fim", "2026-02-30")]
    public void Data_invalida_e_recusada(string coluna, string data) =>
        Assert.Equal(
            $"Base de dados inválida: a tabela classificacoes tem data inválida na coluna {coluna}",
            Recusa(nucleo => Trocar(nucleo, "classificacoes", coluna, data)));

    [Fact]
    public void Municipio_sem_codigo_numerico_e_recusado() =>
        Assert.Equal(
            "Base de dados inválida: a tabela municipios tem valor de tipo errado na coluna codigo",
            Recusa(nucleo => Trocar(nucleo, "municipios", "codigo", "431490A")));

    [Fact]
    public void Mensagem_repetida_e_recusada()
    {
        const string abertura = "\"mensagens\":{";
        var json = Embutida().ToJsonString();
        var posicao = json.IndexOf(abertura + "\"", StringComparison.Ordinal) + abertura.Length;
        var repetida = json.Insert(posicao, "\"REPETIDA\":\"a\",\"REPETIDA\":\"b\",");

        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora(repetida));

        Assert.Equal(500, erro.Status);
        Assert.EndsWith(" tem a mensagem REPETIDA repetida", erro.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Json_quebrado_e_recusado_com_a_causa()
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora("{"));

        Assert.Equal("Base de dados inválida", erro.Message);
        Assert.IsAssignableFrom<JsonException>(erro.InnerException);
    }

    [Fact]
    public void Problema_ausente_e_recusado() =>
        Assert.StartsWith(
            "Base de dados inválida: \"erros\" não tem o problema",
            Recusa(nucleo => nucleo["erros"]!["problemas"]!.AsArray().RemoveAt(0)),
            StringComparison.Ordinal);
}
