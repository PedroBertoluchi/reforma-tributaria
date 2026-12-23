using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization.Metadata;

namespace Bertoluchi.ReformaTributaria.Testes;

public class TiposTestes(ITestOutputHelper saida)
{
    private static JsonNode? SemNulos(JsonNode? no) => no switch
    {
        JsonObject objeto => new JsonObject(objeto.Where(p => p.Value is not null)
            .OrderBy(p => p.Key, StringComparer.Ordinal)
            .Select(p => KeyValuePair.Create(p.Key, SemNulos(p.Value)))),
        JsonArray lista => new JsonArray([.. lista.Select(SemNulos)]),
        null => null,
        _ => no.DeepClone(),
    };

    private static string Normal(string json) => SemNulos(JsonNode.Parse(json))!.ToJsonString();

    private static object? Chamar(Calculadora calculadora, string rota, string corpo, out JsonTypeInfo tipo)
    {
        var tipos = ContextoTipado.Oficial;
        const string baseDeCalculo = "/api/calculadora/base-calculo/";
        const string simples = "/api/calculadora/observabilidade/simples-nacional";
        T Ler<T>(JsonTypeInfo<T> info) => JsonSerializer.Deserialize(corpo, info) ?? throw new JsonException();
        switch (rota)
        {
            case "/api/calculadora/regime-geral":
                tipo = tipos.Roc;
                return calculadora.Calcular(Ler(tipos.Operacao));
            case "/api/calculadora/observabilidade/regime-geral":
                tipo = tipos.Observacao;
                return calculadora.Observar(Ler(tipos.Operacao));
            case "/api/calculadora/pedagio":
                tipo = tipos.PedagioCalculado;
                return calculadora.CalcularPedagio(Ler(tipos.OperacaoDePedagio));
            case baseDeCalculo + "base-calculo-unificada":
                tipo = tipos.BaseUnificadaCalculada;
                return calculadora.CalcularBase(Ler(tipos.EntradaBaseUnificada));
            case baseDeCalculo + "base-calculo-unificada-nfse":
                tipo = tipos.BaseNfseCalculada;
                return calculadora.CalcularBase(Ler(tipos.EntradaBaseNfse));
            case baseDeCalculo + "cbs-ibs-mercadorias":
                tipo = tipos.BaseMercadoriaCalculada;
                return calculadora.CalcularBase(Ler(tipos.EntradaBaseCbsIbsMercadorias));
            case baseDeCalculo + "is-mercadorias":
                tipo = tipos.BaseMercadoriaCalculada;
                return calculadora.CalcularBase(Ler(tipos.EntradaBaseSeletivoMercadorias));
            case simples:
                tipo = tipos.SimplesCalculado;
                return calculadora.CalcularSimplesNacional(Ler(tipos.OperacaoDoSimples));
            default:
                tipo = tipos.SimplesCalculado;
                return calculadora.CalcularSimplesNacional(Ler(tipos.OperacaoDoSimples), Apuracao.NaoAssistida);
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
        var rotas = new HashSet<string>(StringComparer.Ordinal);
        var rotasLidas = new HashSet<string>(StringComparer.Ordinal);
        int saidas = 0, entradas = 0, foraDoTipo = 0, recusas = 0;
        foreach (var arquivo in Directory.GetFiles(Path.Combine(Conformidade.Pasta, familia), "*.json"))
        {
            using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
            foreach (var caso in documento.RootElement.EnumerateArray())
            {
                var rota = caso.TryGetProperty("caminho", out var caminho)
                    ? caminho.GetString()!
                    : "/api/calculadora/" + familia;
                var corpo = Conformidade.Corpo(caso.GetProperty("entrada"));
                var resposta = calculadora.Executar(rota, corpo);
                rotas.Add(rota);
                try
                {
                    var obtido = Chamar(calculadora, rota, corpo, out var tipo);
                    rotasLidas.Add(rota);
                    entradas++;
                    var texto = JsonSerializer.Serialize(obtido, tipo);
                    if (resposta.Status != 200 || Normal(texto) != Normal(resposta.Corpo))
                    {
                        var diferenca = Diferenca(Normal(resposta.Corpo), Normal(texto));
                        falhas.Add($"{caso.GetProperty("nome")}: entrada {resposta.Status} {diferenca} {corpo}");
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
                        var nome = caso.GetProperty("nome");
                        falhas.Add($"{nome}: status {resposta.Status} tipado {erro.Status} {erro.Message}");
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
            $"{familia}: {saidas} saídas relidas, {entradas} entradas tipadas, {recusas} recusas, "
                + $"{foraDoTipo} fora do tipo, {falhas.Count} falhas"));
        Assert.NotEmpty(rotas);
        Assert.Subset(rotasLidas, rotas);
        Assert.True(falhas.Count == 0, string.Join('\n', falhas.Take(10)));
    }

    private static string Curto(string texto) => texto.Length > 400 ? texto[..400] : texto;

    private static string Diferenca(string esperado, string obtido)
    {
        var de = Math.Max(0, esperado.Zip(obtido).TakeWhile(p => p.First == p.Second).Count() - 100);
        var daResposta = Curto(esperado[Math.Min(de, esperado.Length)..]);
        return $"\n  A {daResposta}\n  B {Curto(obtido[Math.Min(de, obtido.Length)..])}\n  ";
    }

    private static void Chamar200(RespostaDeServico resposta, string rota, JsonElement caso, List<string> falhas)
    {
        var tipos = ContextoTipado.Oficial;
        JsonTypeInfo tipo = rota switch
        {
            "/api/calculadora/regime-geral" => tipos.Roc,
            "/api/calculadora/observabilidade/regime-geral" => tipos.Observacao,
            "/api/calculadora/pedagio" => tipos.PedagioCalculado,
            "/api/calculadora/base-calculo/base-calculo-unificada" => tipos.BaseUnificadaCalculada,
            "/api/calculadora/base-calculo/base-calculo-unificada-nfse" => tipos.BaseNfseCalculada,
            _ when rota.Contains("mercadorias", StringComparison.Ordinal) => tipos.BaseMercadoriaCalculada,
            _ => tipos.SimplesCalculado,
        };
        var lido = JsonSerializer.Deserialize(resposta.Corpo, tipo);
        var relido = JsonSerializer.Serialize(lido, tipo);
        if (Normal(relido) != Normal(resposta.Corpo))
        {
            var nome = caso.GetProperty("nome");
            falhas.Add($"{nome}: saída\n  {Curto(Normal(resposta.Corpo))}\n  {Curto(Normal(relido))}");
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
            """
            {"id":"1","versao":"1.0.0","municipio":4314902,"uf":"RS","dhFatoGerador":"2026-05-05T10:00:00-03:00",
             "itens":[{"numero":1,"cst":"000","cClassTrib":"999999","baseCalculo":100}]}
            """);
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
        var numeros = Enumerable.Range(1, 1500);
        var itens = string.Join(
            ',', numeros.Select(i => string.Create(CultureInfo.InvariantCulture, $$"""{"numero":{{i}}}""")));
        var resposta = new Calculadora().Executar(
            "/api/calculadora/observabilidade/simples-nacional",
            $$"""{"data":"2027-01-10","itens":[{{itens}}]}""");
        Assert.DoesNotContain("acima do limite", resposta.Corpo, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("""{"NCM":"22030000","NBS":"101011100"}""", "22030000", "101011100")]
    [InlineData("""{"ncm":"1","NCM":"2","NBS":"3","nbs":"4"}""", "2", "4")]
    [InlineData("""{"NCM":"2","ncm":"1","nbs":"4","NBS":"3"}""", "1", "3")]
    [InlineData("""{"ncm":"1","NCM":null}""", null, null)]
    public void Item_do_simples_le_a_nomenclatura_em_maiusculas(string json, string? ncm, string? nbs)
    {
        var item = JsonSerializer.Deserialize<ItemDoSimples>(json)!;

        Assert.Equal((ncm, nbs), (item.Ncm, item.Nbs));
    }

    [Fact]
    public void Item_do_simples_respeita_as_opcoes_de_quem_le()
    {
        var item = JsonSerializer.Deserialize<ItemDoSimples>(
            """{"Numero":"7","NCM":"22030000","BaseCalculo":10.50}""", JsonSerializerOptions.Web)!;

        Assert.Equal((7L, "22030000", "10.50"), (item.Numero, item.Ncm, item.BaseCalculo.ToString()));
    }

    [Fact]
    public void Item_do_simples_vai_e_volta_com_os_nomes_do_servico()
    {
        var item = new ItemDoSimples
        {
            Numero = 1,
            CAtivSN = "01",
            CClassTrib = "000001",
            BaseCalculo = 10.50m,
            Ncm = "22030000",
            PIBSSN = 1.25m,
            TribISSQN = 1,
        };

        var texto = JsonSerializer.Serialize(item);

        const string esperado = """
            {"numero":1,"cAtivSN":"01","cClassTrib":"000001","baseCalculo":"10.50","valorImpostoSeletivo":null,
            "ncm":"22030000","nbs":null,"pIBSSN":"1.25","pCBSSN":null,"tribISSQN":1,"tpRetISSQN":null,"tpBM":null}
            """;
        Assert.Equal(esperado.ReplaceLineEndings(""), texto);
        Assert.Equal(item, JsonSerializer.Deserialize<ItemDoSimples>(texto));
    }

    [Theory]
    [InlineData("""{"ncm":22030000}""")]
    [InlineData("""{"numero":1.5}""")]
    [InlineData("""{"baseCalculo":true}""")]
    [InlineData("[]")]
    public void Item_do_simples_fora_do_tipo_gera_erro_de_json(string json) =>
        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<ItemDoSimples>(json));

    [Fact]
    public void Versao_informa_os_dois_motores()
    {
        var versao = Calculadora.VersaoEmbutida;
        Assert.NotEmpty(versao.Motor);
        Assert.NotEmpty(versao.MotorSimples);
    }
}
