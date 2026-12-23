using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Testes;

public class BaseAlteradaTestes(ITestOutputHelper saida)
{
    private static readonly Lazy<Calculadora> Alterada = new(Montar);

    private static Calculadora Montar()
    {
        using var fluxo = typeof(Calculadora).Assembly.GetManifestResourceStream("nucleo.json")!;
        var nucleo = JsonNode.Parse(fluxo)!;
        var novas = JsonNode.Parse(File.ReadAllText(Caminho("linhas.json")))!.AsObject();
        foreach (var (tabela, acrescimo) in novas)
        {
            var linhas = nucleo["tabelas"]![tabela]!["linhas"]!.AsArray();
            foreach (var linha in acrescimo!["linhas"]!.AsArray())
            {
                linhas.Add(linha!.DeepClone());
            }
        }

        return new Calculadora(nucleo.ToJsonString());
    }

    private static string Caminho(string arquivo) => Path.Combine(Conformidade.Pasta, "base-alterada", arquivo);

    private static string Data(string uf, int? municipio, DateOnly data) =>
        string.Join(' ', Alterada.Value.AliquotasVigentes(data, uf, municipio).Select(a => a.Valor));

    [Fact]
    public void Vetores_da_base_alterada()
    {
        using var documento = JsonDocument.Parse(File.ReadAllText(Caminho("casos.json")));
        var falhas = new List<string>();
        var total = 0;
        foreach (var caso in documento.RootElement.EnumerateArray())
        {
            total++;
            var rota = caso.GetProperty("rota").GetString()!;
            var entrada = Conformidade.Corpo(caso.GetProperty("entrada"));
            var resposta = Alterada.Value.Executar(rota, entrada);
            Assert.Equal(resposta, Alterada.Value.Executar(rota, entrada));
            using var obtido = JsonDocument.Parse(resposta.Corpo);
            if (resposta.Status != caso.GetProperty("status").GetInt32()
                || !Conformidade.MesmoCorpo(caso.GetProperty("saida"), obtido.RootElement))
            {
                var esperado = caso.GetProperty("saida").GetRawText();
                var ponto = esperado.Zip(resposta.Corpo).TakeWhile(p => p.First == p.Second).Count();
                var de = Math.Max(0, ponto - 80);
                falhas.Add(
                    $"{caso.GetProperty("nome")}: {caso.GetProperty("status")}/{resposta.Status}\n"
                        + $"  esperado {Trecho(esperado, de)}\n  obtido   {Trecho(resposta.Corpo, de)}");
            }
        }

        var relatorio = new StringBuilder();
        relatorio.AppendLine(CultureInfo.InvariantCulture, $"base-alterada: {total - falhas.Count}/{total} iguais");
        falhas.Take(10).ToList().ForEach(f => relatorio.AppendLine(f));
        saida.WriteLine(relatorio.ToString());
        Assert.True(total > 0 && falhas.Count == 0, relatorio.ToString());
    }

    private static string Trecho(string texto, int de) =>
        texto.Substring(Math.Min(de, texto.Length), Math.Min(200, Math.Max(0, texto.Length - de)));

    [Fact]
    public void Aliquota_propria_do_ente_nas_consultas()
    {
        Assert.Equal("0.90 1.60 0.50", Data("RS", 4314902, new DateOnly(2026, 5, 5)));
        Assert.Equal(
            "1.20 0.10 0.00",
            string.Join(' ', Alterada.Value.AliquotasVigentes(new DateOnly(2026, 8, 1)).Select(a => a.Valor)));
        Assert.Equal(
            "1.20 0.10 0.50",
            string.Join(
                ' ',
                Alterada.Value.AliquotasVigentes(new DateOnly(2026, 8, 1), municipio: 4314902).Select(a => a.Valor)));
        Assert.All(
            Alterada.Value.AliquotasVigentes(new DateOnly(2026, 5, 5), "RS", 4314902),
            a => Assert.Equal(OrigemDaAliquota.Oficial, a.Origem));
    }

    [Theory]
    [InlineData("2026-05-05", "RJ", null, "Error instantiating class")]
    [InlineData("2026-05-05", "BA", 2927408, "Error instantiating class")]
    [InlineData("2026-06-01", "CE", null, "Query did not return a unique result: 2")]
    public void Aliquota_propria_invalida_nas_consultas(string data, string uf, int? municipio, string inicio)
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => Alterada.Value.AliquotasVigentes(
            DateOnly.ParseExact(data, "yyyy-MM-dd", CultureInfo.InvariantCulture), uf, municipio));
        Assert.Equal(500, erro.Status);
        Assert.StartsWith(inicio, erro.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Local_muda_o_valor()
    {
        Assert.True(Alterada.Value.LocalMudaValor(new DateOnly(2026, 5, 5)));
        Assert.False(new Calculadora().LocalMudaValor(new DateOnly(2026, 5, 5)));
    }
}
