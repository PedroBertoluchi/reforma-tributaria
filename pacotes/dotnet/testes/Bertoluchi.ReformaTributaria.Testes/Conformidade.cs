using System.Diagnostics;
using System.Globalization;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Xunit.Abstractions;

namespace Bertoluchi.ReformaTributaria.Testes;

public class Conformidade(ITestOutputHelper saida)
{
    internal static readonly string Pasta = typeof(Conformidade).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == "Vetores").Value!;

    private static string Rota(JsonElement caso, string familia) =>
        caso.TryGetProperty("caminho", out var c) ? c.GetString()! : "/api/calculadora/" + familia;

    internal static string Corpo(JsonElement entrada) =>
        entrada.ValueKind == JsonValueKind.String && entrada.GetString() is ['{' or '[', ..] texto ? texto : entrada.GetRawText();

    private static bool Iguais(JsonElement a, JsonElement b)
    {
        if (a.ValueKind != b.ValueKind)
        {
            return false;
        }

        return a.ValueKind switch
        {
            JsonValueKind.Object => a.EnumerateObject().Count() == b.EnumerateObject().Count()
                && a.EnumerateObject().Zip(b.EnumerateObject()).All(p => p.First.Name == p.Second.Name && Iguais(p.First.Value, p.Second.Value)),
            JsonValueKind.Array => a.GetArrayLength() == b.GetArrayLength()
                && a.EnumerateArray().Zip(b.EnumerateArray()).All(p => Iguais(p.First, p.Second)),
            JsonValueKind.String => a.GetString() == b.GetString(),
            _ => a.GetRawText() == b.GetRawText(),
        };
    }

    internal static bool MesmoCorpo(JsonElement esperado, JsonElement obtido)
    {
        if (!esperado.TryGetProperty("title", out var titulo) || titulo.ValueKind != JsonValueKind.String
            || titulo.GetString() != "Campos inválidos.")
        {
            return Iguais(esperado, obtido);
        }

        return esperado.EnumerateObject().Select(p => p.Name).SequenceEqual(obtido.EnumerateObject().Select(p => p.Name))
            && esperado.EnumerateObject().All(p => p.Name == "detail"
                ? Partes(p.Value).SequenceEqual(Partes(obtido.GetProperty(p.Name)))
                : Iguais(p.Value, obtido.GetProperty(p.Name)));
    }

    private static IEnumerable<string> Partes(JsonElement detalhe)
    {
        var texto = detalhe.GetString()!;
        var inicio = texto.IndexOf('[', StringComparison.Ordinal);
        return inicio < 0
            ? [texto]
            : texto[inicio..].TrimEnd().Split("] [", StringSplitOptions.None)
                .Select(p => p.Trim('[', ']'))
                .Order(StringComparer.Ordinal)
                .Prepend(texto[..inicio]);
    }

    [Theory]
    [InlineData("base-calculo")]
    [InlineData("pedagio")]
    [InlineData("simples-nacional")]
    [InlineData("regime-geral")]
    [InlineData("observabilidade")]
    public void Familia_portada(string familia) => Conferir(familia);

    [Fact]
    public void Conferencia_nao_disputa_arquivo_com_o_teste_de_outro_alvo()
    {
        var caminho = Path.Combine(Path.GetTempPath(), "conformidade-pedagio.txt");
        using var ocupado = new FileStream(caminho, FileMode.OpenOrCreate, FileAccess.Read, FileShare.Read);
        Conferir("pedagio");
    }

    private void Conferir(string familia)
    {
        var calculadora = new Calculadora();
        var falhas = new List<string>();
        var relatorio = new StringBuilder();
        var relogio = new Stopwatch();
        int total = 0, iguais = 0;
        foreach (var arquivo in Directory.GetFiles(Path.Combine(Pasta, familia), "*.json").Order(StringComparer.Ordinal))
        {
            using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
            int noArquivo = 0, certos = 0;
            foreach (var caso in documento.RootElement.EnumerateArray())
            {
                noArquivo++;
                var rota = Rota(caso, familia);
                var entrada = Corpo(caso.GetProperty("entrada"));
                relogio.Start();
                var resposta = calculadora.Executar(rota, entrada);
                relogio.Stop();
                Assert.Equal(resposta, calculadora.Executar(rota, entrada));
                using var obtido = JsonDocument.Parse(resposta.Corpo);
                if (resposta.Status == caso.GetProperty("status").GetInt32() && MesmoCorpo(caso.GetProperty("saida"), obtido.RootElement))
                {
                    certos++;
                }
                else
                {
                    falhas.Add($"{caso.GetProperty("nome")}: esperado {caso.GetProperty("status")} {caso.GetProperty("saida").GetRawText()}\n obtido {resposta.Status} {resposta.Corpo}");
                }
            }

            relatorio.AppendLine(CultureInfo.InvariantCulture, $"{familia}/{Path.GetFileName(arquivo)}: {certos}/{noArquivo} iguais");
            total += noArquivo;
            iguais += certos;
        }

        relatorio.AppendLine(CultureInfo.InvariantCulture, $"{familia}: {iguais}/{total} iguais; média {relogio.Elapsed.TotalMilliseconds / total:F4} ms por cálculo");
        falhas.Take(10).ToList().ForEach(f => relatorio.AppendLine(f.Length > 600 ? f[..600] : f));
        saida.WriteLine(relatorio.ToString());
        Assert.True(iguais == total, relatorio.ToString());
    }
}
