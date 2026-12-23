using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization.Metadata;
using Xunit.Abstractions;

namespace Bertoluchi.ReformaTributaria.Testes;

public class TiposTestes(ITestOutputHelper saida)
{
    private static JsonNode? SemNulos(JsonNode? no) => no switch
    {
        JsonObject o => new JsonObject(o.Where(p => p.Value is not null)
            .OrderBy(p => p.Key, StringComparer.Ordinal)
            .Select(p => KeyValuePair.Create(p.Key, SemNulos(p.Value)))),
        JsonArray a => new JsonArray([.. a.Select(SemNulos)]),
        null => null,
        _ => no.DeepClone(),
    };

    private static string Normal(string json) => SemNulos(JsonNode.Parse(json))!.ToJsonString();

    private static object? Chamar(Calculadora c, string rota, string corpo, out JsonTypeInfo tipo)
    {
        var t = ContextoTipado.Oficial;
        const string baseDeCalculo = "/api/calculadora/base-calculo/";
        const string simples = "/api/calculadora/observabilidade/simples-nacional";
        T Ler<T>(JsonTypeInfo<T> info) => JsonSerializer.Deserialize(corpo, info) ?? throw new JsonException();
        switch (rota)
        {
            case "/api/calculadora/regime-geral":
                tipo = t.Roc;
                return c.Calcular(Ler(t.Operacao));
            case "/api/calculadora/observabilidade/regime-geral":
                tipo = t.Observacao;
                return c.Observar(Ler(t.Operacao));
            case "/api/calculadora/pedagio":
                tipo = t.PedagioCalculado;
                return c.CalcularPedagio(Ler(t.OperacaoDePedagio));
            case baseDeCalculo + "base-calculo-unificada":
                tipo = t.BaseUnificadaCalculada;
                return c.CalcularBase(Ler(t.EntradaBaseUnificada));
            case baseDeCalculo + "base-calculo-unificada-nfse":
                tipo = t.BaseNfseCalculada;
                return c.CalcularBase(Ler(t.EntradaBaseNfse));
            case baseDeCalculo + "cbs-ibs-mercadorias":
                tipo = t.BaseMercadoriaCalculada;
                return c.CalcularBase(Ler(t.EntradaBaseCbsIbsMercadorias));
            case baseDeCalculo + "is-mercadorias":
                tipo = t.BaseMercadoriaCalculada;
                return c.CalcularBase(Ler(t.EntradaBaseSeletivoMercadorias));
            case simples:
                tipo = t.SimplesCalculado;
                return c.CalcularSimplesNacional(Ler(t.OperacaoDoSimples));
            default:
                tipo = t.SimplesCalculado;
                return c.CalcularSimplesNacional(Ler(t.OperacaoDoSimples), Apuracao.NaoAssistida);
        }
    }

    [Theory]
    [InlineData("base-calculo")]
    [InlineData("pedagio")]
    [InlineData("simples-nacional")]
    [InlineData("regime-geral")]
    [InlineData("observabilidade")]
    public void Saida_tipada_igual_ao_modo_compativel(string familia)
    {
        var calculadora = new Calculadora();
        var falhas = new List<string>();
        int saidas = 0, entradas = 0, foraDoTipo = 0, recusas = 0;
        foreach (var arquivo in Directory.GetFiles(Path.Combine(Conformidade.Pasta, familia), "*.json"))
        {
            using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
            foreach (var caso in documento.RootElement.EnumerateArray())
            {
                var rota = caso.TryGetProperty("caminho", out var c) ? c.GetString()! : "/api/calculadora/" + familia;
                var corpo = Conformidade.Corpo(caso.GetProperty("entrada"));
                var resposta = calculadora.Executar(rota, corpo);
                try
                {
                    var tipavel = corpo.Replace("\"NCM\":", "\"ncm\":", StringComparison.Ordinal).Replace("\"NBS\":", "\"nbs\":", StringComparison.Ordinal);
                    var obtido = Chamar(calculadora, rota, tipavel, out var tipo);
                    entradas++;
                    var texto = JsonSerializer.Serialize(obtido, tipo);
                    if (resposta.Status != 200 || Normal(texto) != Normal(resposta.Corpo))
                    {
                        falhas.Add($"{caso.GetProperty("nome")}: entrada {resposta.Status} {Diferenca(Normal(resposta.Corpo), Normal(texto))} {corpo}");
                    }
                }
                catch (JsonException)
                {
                    foraDoTipo++;
                }
                catch (ErroDeCalculo erro)
                {
                    recusas++;
                    if (erro.Status != resposta.Status)
                    {
                        falhas.Add($"{caso.GetProperty("nome")}: status {resposta.Status} tipado {erro.Status} {erro.Mensagem}");
                    }
                }

                if (resposta.Status == 200)
                {
                    saidas++;
                    Chamar200(resposta, rota, caso, falhas);
                }
            }
        }

        saida.WriteLine(string.Create(
            CultureInfo.InvariantCulture,
            $"{familia}: {saidas} saídas relidas, {entradas} entradas tipadas, {recusas} recusas, {foraDoTipo} fora do tipo, {falhas.Count} falhas"));
        Assert.True(falhas.Count == 0, string.Join('\n', falhas.Take(10)));
    }

    private static string Curto(string texto) => texto.Length > 400 ? texto[..400] : texto;

    private static string Diferenca(string a, string b)
    {
        var de = Math.Max(0, a.Zip(b).TakeWhile(p => p.First == p.Second).Count() - 100);
        return $"\n  A {Curto(a[Math.Min(de, a.Length)..])}\n  B {Curto(b[Math.Min(de, b.Length)..])}\n  ";
    }

    private static void Chamar200(RespostaDeServico resposta, string rota, JsonElement caso, List<string> falhas)
    {
        var t = ContextoTipado.Oficial;
        JsonTypeInfo tipo = rota switch
        {
            "/api/calculadora/regime-geral" => t.Roc,
            "/api/calculadora/observabilidade/regime-geral" => t.Observacao,
            "/api/calculadora/pedagio" => t.PedagioCalculado,
            "/api/calculadora/base-calculo/base-calculo-unificada" => t.BaseUnificadaCalculada,
            "/api/calculadora/base-calculo/base-calculo-unificada-nfse" => t.BaseNfseCalculada,
            _ when rota.Contains("mercadorias", StringComparison.Ordinal) => t.BaseMercadoriaCalculada,
            _ => t.SimplesCalculado,
        };
        var relido = JsonSerializer.Serialize(JsonSerializer.Deserialize(resposta.Corpo, tipo), tipo);
        if (Normal(relido) != Normal(resposta.Corpo))
        {
            falhas.Add($"{caso.GetProperty("nome")}: saída\n  {Curto(Normal(resposta.Corpo))}\n  {Curto(Normal(relido))}");
        }
    }

    [Fact]
    public void Erro_traz_status_titulo_e_codigo()
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora().Calcular(new Operacao
        {
            Id = "1",
            Versao = "1.0.0",
            Municipio = 4314902,
            Uf = "RS",
            DhFatoGerador = "2026-05-05T10:00:00-03:00",
            Itens = [new ItemDaOperacao { Numero = 1, Cst = "000", CClassTrib = "999999", BaseCalculo = 100 }],
        }));
        var direto = new Calculadora().Executar(
            "/api/calculadora/regime-geral",
            """{"id":"1","versao":"1.0.0","municipio":4314902,"uf":"RS","dhFatoGerador":"2026-05-05T10:00:00-03:00","itens":[{"numero":1,"cst":"000","cClassTrib":"999999","baseCalculo":100}]}""");
        Assert.Equal(direto.Status, erro.Status);
        Assert.NotEmpty(erro.Titulo);
        Assert.Equal("REG-005", erro.Codigo);
    }

    [Fact]
    public void Recusa_da_observabilidade_traz_as_violacoes()
    {
        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora().Observar(new Operacao()));
        Assert.Equal(422, erro.Status);
        Assert.Equal("Erros no processamento do cálculo", erro.Titulo);
        Assert.NotEmpty(erro.Erros);
        Assert.All(erro.Erros, v => Assert.NotEmpty(v.Code));
    }

    [Fact]
    public void Simples_aceita_mais_de_mil_itens()
    {
        var itens = string.Join(',', Enumerable.Range(1, 1500).Select(i => string.Create(CultureInfo.InvariantCulture, $$"""{"numero":{{i}}}""")));
        var resposta = new Calculadora().Executar(
            "/api/calculadora/observabilidade/simples-nacional", $$"""{"data":"2027-01-10","itens":[{{itens}}]}""");
        Assert.DoesNotContain("acima do limite", resposta.Corpo, StringComparison.Ordinal);
    }

    [Fact]
    public void Versao_informa_os_dois_motores()
    {
        var versao = new Calculadora().Versao();
        Assert.NotEmpty(versao.Motor);
        Assert.NotEmpty(versao.MotorSimples);
    }
}
