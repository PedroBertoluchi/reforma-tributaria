using System.Reflection;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor;

namespace Bertoluchi.ReformaTributaria.Testes;

public class MotorTestes
{
    private static DecimalExato? Avaliar(string expressao) =>
        Expressao.Avaliar(expressao, nome => nome switch
        {
            "aliquota" => DecimalExato.Ler("0.009"),
            "percentualReducao" => DecimalExato.Ler("0.6"),
            "pRedutorCompraGov" => DecimalExato.Ler("10"),
            _ => null,
        });

    [Theory]
    [InlineData("1+2*3", "7")]
    [InlineData("(1+2)*3", "9")]
    [InlineData("10-2-3", "5")]
    [InlineData(" 1 / 3 ", "0.3333333333333333333333333333333333")]
    [InlineData("-(2+3)", "-5")]
    [InlineData("0.10+0.2", "0.30")]
    [InlineData("aliquota", "0.009")]
    [InlineData("aliquota*(1-percentualReducao)*(1-pRedutorCompraGov/100)", "0.00324")]
    public void Expressao_com_conta_exata(string expressao, string esperado) =>
        Assert.Equal(esperado, Avaliar(expressao)?.ToString());

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("1+")]
    [InlineData("1 2")]
    [InlineData("(1")]
    [InlineData("1)")]
    [InlineData("1;2")]
    [InlineData("1.")]
    [InlineData(".5")]
    [InlineData("1..2")]
    [InlineData("1e999999999")]
    [InlineData("2^10")]
    [InlineData("desconhecida")]
    [InlineData("aliquota()")]
    [InlineData("System.Environment.Exit(1)")]
    [InlineData("__proto__")]
    [InlineData("\"1\"")]
    [InlineData("1/0")]
    [InlineData("1/(2-2)")]
    public void Expressao_fora_da_gramatica_nao_tem_valor(string expressao) => Assert.Null(Avaliar(expressao));

    [Fact]
    public void Expressao_profunda_ou_longa_e_recusada()
    {
        Assert.Null(Avaliar(new string('(', 200) + "1" + new string(')', 200)));
        Assert.Null(Avaliar(new string('-', 400) + "1"));
        Assert.Null(Avaliar(string.Concat(Enumerable.Repeat("1+", 100_000)) + "1"));
        Assert.Equal("1", Avaliar(new string('(', 31) + "1" + new string(')', 31))?.ToString());
    }

    [Theory]
    [InlineData("/api/calculadora/regime-geral")]
    [InlineData("/api/calculadora/observabilidade/regime-geral")]
    public void Corpo_hostil_vira_erro_400(string rota)
    {
        var calculadora = new Calculadora();
        string[] corpos =
        [
            "", "null", "[]", "1", "\"x\"", "{\"id\":", "{\"a\":" + new string('[', 100_000),
            "{\"itens\":{}}", "{\"itens\":[1]}", "{\"municipio\":1e999999999}", "{\"municipio\":\"x\"}",
            "{\"itens\":[{\"baseCalculo\":" + new string('9', 10_000) + "}]}",
            "{\"dhFatoGerador\":\"9999-99-99T99:99:99Z\"}", "{\"id\":\"\\ud800\"}",
        ];
        Assert.All(corpos, c => Assert.Equal(400, calculadora.Executar(rota, c).Status));
    }

    [Theory]
    [InlineData("/api/calculadora/regime-geral", 200)]
    [InlineData("/api/calculadora/observabilidade/regime-geral", 200)]
    public void Componentes_gigantes_nao_derrubam(string rota, int status)
    {
        var grande = new string('9', 999);
        var corpo = "{\"id\":\"a\",\"versao\":\"1\",\"municipio\":4314902,\"tpDoc\":55,"
            + "\"dhFatoGerador\":\"2026-01-01T09:00:00Z\",\"itens\":[{\"numero\":1,"
            + "\"cst\":\"000\",\"cClassTrib\":\"000001\","
            + "\"gComponentesBC\":{\"vProd\":" + grande + ",\"vFrete\":" + grande + "}}]}";
        Assert.Equal(status, new Calculadora().Executar(rota, corpo).Status);
    }

    [Theory]
    [InlineData("regime-geral")]
    [InlineData("observabilidade")]
    public void Saida_igual_byte_a_byte(string familia)
    {
        var pasta = typeof(MotorTestes).Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == "Vetores").Value!;
        var calculadora = new Calculadora();
        var diferentes = new List<string>();
        foreach (var arquivo in Directory.GetFiles(Path.Combine(pasta, familia), "*.json"))
        {
            using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
            foreach (var caso in documento.RootElement.EnumerateArray())
            {
                var saida = caso.GetProperty("saida");
                if (saida.TryGetProperty("title", out var titulo) && titulo.GetString() == "Campos inválidos.")
                {
                    continue;
                }

                var entrada = caso.GetProperty("entrada");
                var corpo = entrada.ValueKind == JsonValueKind.String && entrada.GetString() is ['{' or '[', ..] texto
                    ? texto
                    : entrada.GetRawText();
                var rota = caso.TryGetProperty("caminho", out var caminho)
                    ? caminho.GetString()!
                    : "/api/calculadora/" + familia;
                var obtido = calculadora.Executar(rota, corpo).Corpo;
                var esperado = saida.GetRawText();
                if (obtido != esperado)
                {
                    var iguais = obtido.Zip(esperado).TakeWhile(p => p.First == p.Second).Count();
                    var de = Math.Max(0, iguais - 60);
                    var trechoEsperado = esperado[de..Math.Min(esperado.Length, iguais + 60)];
                    var trechoObtido = obtido[de..Math.Min(obtido.Length, iguais + 60)];
                    diferentes.Add($"{caso.GetProperty("nome")}: {trechoEsperado} | {trechoObtido}");
                }
            }
        }

        Assert.True(diferentes.Count == 0, $"{diferentes.Count}\n" + string.Join("\n", diferentes.Take(5)));
    }
}
