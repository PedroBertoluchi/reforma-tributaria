using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class ConcorrenciaTestes
{
    private const int Linhas = 16;
    private const int Calculos = 5000;

    private static readonly string[] Culturas = ["pt-BR", "en-US", "de-DE", "tr-TR", "ar-SA", "fa-IR"];

    [Fact]
    public void Uma_calculadora_compartilhada_responde_como_em_sequencia()
    {
        var trabalhos = Trabalhos();
        var sorteio = new Random(1);
        var ordem = Enumerable.Range(0, Math.Max(Calculos, trabalhos.Count))
            .Select(i => i % trabalhos.Count)
            .OrderBy(_ => sorteio.Next())
            .ToArray();
        var compartilhada = Nova();
        var obtidas = new string[ordem.Length];
        var falhas = new List<Exception>();
        var proximo = -1;
        using var largada = new Barrier(Linhas);
        var linhas = Enumerable.Range(0, Linhas).Select(n => new Thread(() =>
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(Culturas[n % Culturas.Length]);
            CultureInfo.CurrentUICulture = CultureInfo.CurrentCulture;
            largada.SignalAndWait();
            try
            {
                for (var i = Interlocked.Increment(ref proximo);
                    i < ordem.Length;
                    i = Interlocked.Increment(ref proximo))
                {
                    obtidas[i] = trabalhos[ordem[i]](compartilhada);
                }
            }
            catch (Exception erro)
            {
                lock (falhas)
                {
                    falhas.Add(erro);
                }
            }
        })).ToList();
        linhas.ForEach(l => l.Start());
        linhas.ForEach(l => l.Join());

        Assert.Empty(falhas);
        var sozinha = Nova();
        var esperadas = trabalhos.Select(t => t(sozinha)).ToArray();
        Assert.All(Enumerable.Range(0, ordem.Length), i => Assert.Equal(esperadas[ordem[i]], obtidas[i]));
    }

    private static Calculadora Nova()
    {
        using var fluxo = typeof(Calculadora).Assembly.GetManifestResourceStream("nucleo.json")!;
        using var leitor = new StreamReader(fluxo);
        return new Calculadora(leitor.ReadToEnd());
    }

    private static List<Func<Calculadora, string>> Trabalhos()
    {
        var trabalhos = new List<Func<Calculadora, string>>();
        var rotas = new HashSet<string>(StringComparer.Ordinal);
        var tipados = 0;
        string[] familias =
            ["base-calculo", "observabilidade", "pedagio", "regime-geral", "regressao", "simples-nacional"];
        foreach (var familia in familias)
        {
            var pasta = Path.Combine(Conformidade.Pasta, familia);
            foreach (var arquivo in Directory.GetFiles(pasta, "*.json").Order(StringComparer.Ordinal))
            {
                using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
                var posicao = 0;
                foreach (var caso in documento.RootElement.EnumerateArray())
                {
                    var rota = caso.TryGetProperty("caminho", out var caminho)
                        || caso.TryGetProperty("rota", out caminho)
                        ? caminho.GetString()!
                        : "/api/calculadora/" + familia;
                    var entrada = Conformidade.Corpo(caso.GetProperty("entrada"));
                    rotas.Add(rota);
                    trabalhos.Add(x => x.Executar(rota, entrada).ToString());
                    if (posicao++ % 20 == 0 && Tipado(rota, entrada) is { } tipado)
                    {
                        trabalhos.Add(tipado);
                        tipados++;
                    }
                }
            }
        }

        Assert.Equal(Calculadora.Rotas.Order(StringComparer.Ordinal), rotas.Order(StringComparer.Ordinal));
        Assert.True(tipados > 0);
        Consultas(trabalhos);
        return trabalhos;
    }

    private static Func<Calculadora, string>? Tipado(string rota, string entrada) => rota switch
    {
        "/api/calculadora/regime-geral" => Com<Operacao>(entrada, (c, o) => c.Calcular(o)),
        "/api/calculadora/observabilidade/regime-geral" => Com<Operacao>(entrada, (c, o) => c.Observar(o)),
        "/api/calculadora/pedagio" => Com<OperacaoDePedagio>(entrada, (c, o) => c.CalcularPedagio(o)),
        "/api/calculadora/observabilidade/simples-nacional" =>
            Com<OperacaoDoSimples>(entrada, (c, o) => c.CalcularSimplesNacional(o)),
        _ => null,
    };

    private static Func<Calculadora, string>? Com<T>(string entrada, Func<Calculadora, T, object> calculo)
        where T : class
    {
        T? operacao;
        try
        {
            operacao = JsonSerializer.Deserialize<T>(entrada);
        }
        catch (JsonException)
        {
            return null;
        }

        return operacao is null ? null : c => Texto(() => calculo(c, operacao));
    }

    private static string Texto(Func<object?> consulta)
    {
        try
        {
            return JsonSerializer.Serialize(consulta());
        }
        catch (ErroDeCalculo erro)
        {
            return $"{erro.Status} {erro.Codigo} {erro.Message}";
        }
    }

    private static void Consultas(List<Func<Calculadora, string>> trabalhos)
    {
        foreach (var uf in (string[])["AC", "AM", "BA", "CE", "DF", "GO", "MG", "PR", "RJ", "RS", "SC", "SP", "XX"])
        {
            trabalhos.Add(c => Texto(() => c.Municipios(uf)));
            trabalhos.Add(c => Texto(() => c.AliquotasVigentes(new DateOnly(2027, 3, 1), uf)));
        }

        DateOnly[] datas = [new(2000, 1, 1), new(2026, 3, 1), new(2027, 1, 1), new(2029, 6, 30), new(2033, 1, 1)];
        foreach (var data in datas)
        {
            trabalhos.Add(c => Texto(() => c.Classificacoes(data)));
            trabalhos.Add(c => Texto(() => c.Situacoes(data)));
            trabalhos.Add(c => Texto(() => c.LocalMudaValor(data)));
            trabalhos.Add(c => Texto(() => c.AliquotasVigentes(data, "RS", 4314902)));
            foreach (var codigo in (string[])["24021000", "22030000", "87032100", "115021000", "00000000"])
            {
                trabalhos.Add(c => Texto(() => c.TratamentosDoItem(codigo, data)));
                trabalhos.Add(c => Texto(() => c.Seletivo(codigo, data)));
            }
        }

        string[] buscas = ["cerveja", "CAFÉ", "iogurte", "2203", "serviço de transporte", "1.0101", "inexistente"];
        foreach (var busca in buscas)
        {
            trabalhos.Add(c => Texto(() => c.BuscarNcm(busca)));
            trabalhos.Add(c => Texto(() => c.BuscarNbs(busca)));
            trabalhos.Add(c => Texto(() => c.BuscarNcm(busca, new DateOnly(2027, 1, 1))));
        }

        trabalhos.Add(_ => Texto(() => Calculadora.VersaoEmbutida));
        trabalhos.Add(c => Texto(() => c.Cobranca));
    }
}
