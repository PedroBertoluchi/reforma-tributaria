using System.Diagnostics;
using System.Globalization;
using System.Reflection;
using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class Conformidade(ITestOutputHelper saida)
{
    internal static readonly string Pasta = typeof(Conformidade).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().Single(a => a.Key == "Vetores").Value!;

    private static string Rota(JsonElement caso, string familia) =>
        caso.TryGetProperty("caminho", out var caminho) ? caminho.GetString()! : "/api/calculadora/" + familia;

    internal static string Corpo(JsonElement entrada) =>
        entrada.ValueKind == JsonValueKind.String && entrada.GetString() is ['{' or '[', ..] texto
            ? texto
            : entrada.GetRawText();

    private static bool Iguais(JsonElement esperado, JsonElement obtido)
    {
        if (esperado.ValueKind != obtido.ValueKind)
        {
            return false;
        }

        return esperado.ValueKind switch
        {
            JsonValueKind.Object => esperado.EnumerateObject().Count() == obtido.EnumerateObject().Count()
                && esperado.EnumerateObject().Zip(obtido.EnumerateObject())
                    .All(p => p.First.Name == p.Second.Name && Iguais(p.First.Value, p.Second.Value)),
            JsonValueKind.Array => esperado.GetArrayLength() == obtido.GetArrayLength()
                && esperado.EnumerateArray().Zip(obtido.EnumerateArray()).All(p => Iguais(p.First, p.Second)),
            JsonValueKind.String => esperado.GetString() == obtido.GetString(),
            _ => esperado.GetRawText() == obtido.GetRawText(),
        };
    }

    internal static bool MesmoCorpo(JsonElement esperado, JsonElement obtido)
    {
        if (!esperado.TryGetProperty("title", out var titulo) || titulo.ValueKind != JsonValueKind.String
            || titulo.GetString() != "Campos inválidos.")
        {
            return Iguais(esperado, obtido);
        }

        var nomes = esperado.EnumerateObject().Select(p => p.Name);
        return nomes.SequenceEqual(obtido.EnumerateObject().Select(p => p.Name))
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

    private void Conferir(string familia)
    {
        var calculadora = new Calculadora();
        var falhas = new List<string>();
        var relatorio = new StringBuilder();
        var relogio = new Stopwatch();
        int total = 0, iguais = 0;
        var pasta = Path.Combine(Pasta, familia);
        foreach (var arquivo in Directory.GetFiles(pasta, "*.json").Order(StringComparer.Ordinal))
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
                var mesmoStatus = resposta.Status == caso.GetProperty("status").GetInt32();
                if (mesmoStatus && MesmoCorpo(caso.GetProperty("saida"), obtido.RootElement))
                {
                    certos++;
                }
                else
                {
                    var esperado = caso.GetProperty("saida").GetRawText();
                    falhas.Add(
                        $"{caso.GetProperty("nome")}: esperado {caso.GetProperty("status")} {esperado}\n"
                            + $" obtido {resposta.Status} {resposta.Corpo}");
                }
            }

            relatorio.AppendLine(
                CultureInfo.InvariantCulture, $"{familia}/{Path.GetFileName(arquivo)}: {certos}/{noArquivo} iguais");
            total += noArquivo;
            iguais += certos;
        }

        var media = relogio.Elapsed.TotalMilliseconds / total;
        relatorio.AppendLine(
            CultureInfo.InvariantCulture, $"{familia}: {iguais}/{total} iguais; média {media:F4} ms por cálculo");
        falhas.Take(10).ToList().ForEach(f => relatorio.AppendLine(f.Length > 600 ? f[..600] : f));
        saida.WriteLine(relatorio.ToString());
        Assert.True(total > 0 && iguais == total, relatorio.ToString());
    }
}
