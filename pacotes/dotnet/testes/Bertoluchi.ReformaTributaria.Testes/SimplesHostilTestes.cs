using System.Globalization;
using System.Reflection;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class SimplesHostilTestes
{
    private const string Assistido = "/api/calculadora/observabilidade/simples-nacional";
    private const string NaoAssistido = Assistido + "/nao-assistido";

    private static readonly string Pasta = typeof(SimplesHostilTestes).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == "Vetores").Value!;

    private readonly Calculadora _calculadora = new();

    private static string Operacao(string itens, string extra = "") =>
        "{\"id\":\"1\",\"versao\":\"1\",\"data\":\"2027-03-01\",\"tpDoc\":\"55\",\"CRT\":\"1\",\"itens\":"
            + itens + extra + "}";

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("\"texto\"")]
    [InlineData("1")]
    [InlineData("{")]
    [InlineData("{\"id\":{}}")]
    [InlineData("{\"id\":\"\\ud800\"}")]
    [InlineData("{\"itens\":{}}")]
    [InlineData("{\"itens\":[1]}")]
    [InlineData("{\"itens\":[{\"numero\":\"abc\"}]}")]
    [InlineData("{\"itens\":[{\"numero\":99999999999}]}")]
    [InlineData("{\"itens\":[{\"ncm\":[]}]}")]
    [InlineData("{\"aliquotasEfetivas\":[]}")]
    [InlineData("{\"aliquotasEfetivas\":{\"fatorR\":\"sim\"}}")]
    [InlineData("{\"aliquotasEfetivas\":{\"fatorR\":\"\\u2003true\"}}")]
    [InlineData("{\"aliquotasEfetivas\":{\"fatorR\":\"\\u00a0true\"}}")]
    [InlineData("{\"aliquotasEfetivas\":{\"anexoI\":\"x\"}}")]
    public void Tipo_trocado_ou_texto_quebrado_vira_400(string corpo) =>
        Assert.Equal(400, _calculadora.Executar(NaoAssistido, corpo).Status);

    [Fact]
    public void Corpo_enorme_ou_profundo_vira_400()
    {
        var profundo = "{\"a\":" + new string('[', 100_000) + new string(']', 100_000) + "}";
        var grande = "{\"a\":\"" + new string('x', 5_000_000) + "\"}";
        Assert.All(new[] { profundo, grande }, c =>
        {
            Assert.Equal(400, _calculadora.Executar(Assistido, c).Status);
            Assert.Equal(400, _calculadora.Executar(NaoAssistido, c).Status);
        });
    }

    [Fact]
    public void Numero_com_10_mil_digitos_nao_derruba()
    {
        var digitos = new string('9', 10_000);
        var item = Operacao(
            "[{\"numero\":1,\"baseCalculo\":" + digitos + ",\"pCBSSN\":\"0." + digitos
                + "\",\"cClassTrib\":\"000001\"}]");
        var resposta = _calculadora.Executar(Assistido, item);
        Assert.Equal(200, resposta.Status);
        Assert.Contains("VSN-002", resposta.Corpo, StringComparison.Ordinal);
        Assert.Equal(400, _calculadora.Executar(Assistido, Operacao("[{\"numero\":" + digitos + "}]")).Status);
        Assert.Equal(422, _calculadora.Executar(Assistido, "{\"tpDoc\":" + digitos + "}").Status);
    }

    [Fact]
    public void Campo_repetido_vale_o_ultimo()
    {
        var repetido = _calculadora.Executar(
            Assistido,
            Operacao("[{\"numero\":1,\"numero\":7,\"ncm\":\"1\",\"NCM\":\"2\"}]", ",\"CRT\":\"9\""));
        var direto = _calculadora.Executar(
            Assistido,
            Operacao("[{\"numero\":7,\"ncm\":\"2\"}]")
                .Replace("\"CRT\":\"1\"", "\"CRT\":\"9\"", StringComparison.Ordinal));
        Assert.Equal(direto, repetido);
    }

    [Fact]
    public void Portugues_e_ingles_respondem_igual_e_repetir_nao_muda()
    {
        var anterior = CultureInfo.CurrentCulture;
        try
        {
            var portugues = Tudo("pt-BR");
            Assert.Equal(portugues, Tudo("en-US"));
            Assert.Equal(portugues, Tudo("pt-BR"));
        }
        finally
        {
            CultureInfo.CurrentCulture = anterior;
        }
    }

    private List<string> Tudo(string cultura)
    {
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(cultura);
        var saidas = new List<string>();
        var pasta = Path.Combine(Pasta, "simples-nacional");
        foreach (var arquivo in Directory.GetFiles(pasta, "*.json").Order(StringComparer.Ordinal))
        {
            using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
            foreach (var caso in documento.RootElement.EnumerateArray())
            {
                var rota = caso.GetProperty("caminho").GetString()!;
                saidas.Add(_calculadora.Executar(rota, caso.GetProperty("entrada").GetRawText()).Corpo);
            }
        }

        var data = new DateOnly(2027, 1, 1);
        saidas.Add(JsonSerializer.Serialize(_calculadora.AliquotasVigentes(data)));
        saidas.Add(JsonSerializer.Serialize(_calculadora.Classificacoes(data)));
        saidas.Add(JsonSerializer.Serialize(_calculadora.Municipios("SP")));
        saidas.Add(JsonSerializer.Serialize(_calculadora.TratamentosDoItem("10064000", data)));
        saidas.Add(JsonSerializer.Serialize(_calculadora.BuscarNcm("Instrumentos", data)));
        return saidas;
    }
}
