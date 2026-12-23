using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class BordasDaApiTestes
{
    private const int ItensAlemDoTeto = 2001;

    [Theory]
    [InlineData("/api/calculadora/regime-geral")]
    [InlineData("/api/calculadora/pedagio")]
    [InlineData("/api/calculadora/base-calculo/base-calculo-unificada")]
    [InlineData("/api/calculadora/observabilidade/simples-nacional")]
    public void Surrogate_solto_cru_responde_como_o_caractere_de_substituicao(string rota)
    {
        var calculadora = new Calculadora();
        RespostaDeServico Enviar(char letra) => calculadora.Executar(rota, "{\"id\":\"" + letra + "\"}");

        Assert.Equal(Enviar('\uFFFD'), Enviar('\uD800'));
    }

    [Theory]
    [InlineData('x', LeituraDoCorpo.LimiteDeCorpo)]
    [InlineData('é', LeituraDoCorpo.LimiteDeCorpo / 2)]
    public void Corpo_acima_do_teto_com_surrogate_solto_e_recusado_sem_copia(char letra, int quantidade)
    {
        const string rota = "/api/calculadora/regime-geral";
        var corpo = new string(letra, quantidade) + '\uD800';
        var calculadora = new Calculadora();

        Assert.Same(corpo, LeituraDoCorpo.SemSurrogateSolto(corpo));
        var resposta = calculadora.Executar(rota, corpo);
        Assert.Equal(400, resposta.Status);
        Assert.Equal(calculadora.Executar(rota, corpo[..^1] + '\uFFFD'), resposta);
    }

    [Fact]
    public void Teto_de_itens_na_api_tipada_nao_fala_em_leitura_de_json()
    {
        var calculadora = new Calculadora();
        var numeros = Enumerable.Range(1, ItensAlemDoTeto).ToList();
        var regimeGeral = new Operacao
        {
            Itens = [.. numeros.Select(numero => new ItemDaOperacao { Numero = numero })],
        };
        var simples = new OperacaoDoSimples
        {
            Itens = [.. numeros.Select(numero => new ItemDoSimples { Numero = numero })],
        };
        Action[] chamadas =
        [
            () => calculadora.Calcular(regimeGeral),
            () => calculadora.Observar(regimeGeral),
            () => calculadora.CalcularSimplesNacional(simples),
        ];

        Assert.All(chamadas, chamada =>
        {
            var erro = Assert.Throws<ErroDeCalculo>(chamada);
            Assert.Equal("Quantidade de itens acima do limite", erro.Message);
            Assert.Equal(400, erro.Status);
            Assert.NotNull(erro.InnerException);
        });
    }

    [Fact]
    public void Escala_fora_do_limite_e_recusada_antes_de_alocar()
    {
        var um = DecimalExato.Ler("1");
        Action[] excessos =
        [
            () => _ = new DecimalExato(1, -200_000_000),
            () => _ = new DecimalExato(1, 10_001),
            () => _ = um with { Escala = 10_001 },
            () => um.ComEscala(10_001),
            () => um.Truncar(-10_001),
            () => um.MoverPontoEsquerda(10_001),
            () => um.MoverPontoDireita(10_001),
        ];

        Assert.All(excessos, excesso => Assert.Throws<ArgumentOutOfRangeException>(excesso));
    }

    [Fact]
    public void Simples_tipado_escreve_o_numero_por_extenso()
    {
        var item = new ItemDoSimples { BaseCalculo = 1000.00m, PIBSSN = 0.0000001m, TribISSQN = 1 };

        Assert.Equal(
            """{"baseCalculo":"1000.00","pIBSSN":"0.0000001","tribISSQN":1}""",
            JsonSerializer.Serialize(item, ContextoTipado.Oficial.ItemDoSimples));
    }

    [Fact]
    public void Conta_passa_do_limite_de_leitura_com_folga()
    {
        var minimo = DecimalExato.Ler("1e-1000");

        Assert.Equal(3000, (minimo * minimo * minimo).Escala);
    }

    [Fact]
    public void Simples_tipado_aceita_item_sem_numero_na_apuracao_nao_assistida()
    {
        var calculado = new Calculadora().CalcularSimplesNacional(
            new OperacaoDoSimples
            {
                Id = "1",
                Versao = "2.0.0",
                Data = "2027-03-15",
                TpDoc = 55,
                CRT = 1,
                AliquotasEfetivas = new AliquotasEfetivas
                {
                    FatorR = true,
                    ImpedimentoSublimite = false,
                    AnexoI = new AnexoEfetivo { PCBSSN = 1.1612m, PIBSSN = 0.0129m },
                },
                Itens =
                [
                    new ItemDoSimples
                    {
                        CAtivSN = "01",
                        CClassTrib = "000001",
                        BaseCalculo = 1000.00m,
                        PIBSSN = 1.25m,
                        PCBSSN = 2.75m,
                        ValorImpostoSeletivo = 0.00m,
                        Ncm = "22030000",
                    },
                ],
            },
            Apuracao.NaoAssistida);

        Assert.Null(Assert.Single(calculado.ResolucaoAliquotas!.Itens).Numero);
    }

    [Fact]
    public void Compra_governamental_sem_redutor_vigente_e_erro_interno_na_observabilidade()
    {
        var resposta = new Calculadora().Executar(
            "/api/calculadora/observabilidade/regime-geral",
            """
            {"id":"1","versao":"1","dhFatoGerador":"2025-03-01T10:00:00-03:00","municipio":4314902,"uf":"RS",
             "gCompraGov":{"tpEnteGov":1,"tpOperGov":1},
             "itens":[{"numero":1,"cst":"000","cClassTrib":"000001","baseCalculo":100}]}
            """);

        Assert.Equal(500, resposta.Status);
        Assert.Contains("Redutor de compra governamental não encontrada.", resposta.Corpo, StringComparison.Ordinal);
    }

    [Fact]
    public void Observacao_com_2000_itens_invalidos_volta_inteira()
    {
        var itens = Enumerable.Range(1, 2000)
            .Select(numero =>
                new ItemDaOperacao { Numero = numero, Cst = "000", CClassTrib = "999999", BaseCalculo = 100 })
            .ToList();
        var observacao = new Calculadora().Observar(new Operacao
        {
            Id = "1",
            Versao = "1.0.0",
            DhFatoGerador = "2027-03-15T10:00:00-03:00",
            Municipio = 4314902,
            Uf = "RS",
            Itens = itens,
        });

        Assert.Equal(2000, observacao.Objetos.Count);
        Assert.All(observacao.Objetos, objeto => Assert.NotEmpty(objeto.Erros!));
    }

    [Fact]
    public void Surrogate_solto_no_corpo_vira_substituto_sem_apagar_texto()
    {
        var calculadora = new Calculadora();
        RespostaDeServico Enviar(string crt) => calculadora.Executar(
            "/api/calculadora/observabilidade/simples-nacional",
            "{\"id\":\"1\",\"versao\":\"2.0.0\",\"data\":\"2027-03-15\",\"tpDoc\":\"55\",\"CRT\":\"" + crt + "\","
                + "\"itens\":[{\"numero\":1,\"cClassTrib\":\"000001\",\"baseCalculo\":\"1000.00\"}]}");

        var resposta = Enviar("a\ud800b");

        Assert.Equal(Enviar("a\uFFFDb"), resposta);
        using var documento = JsonDocument.Parse(resposta.Corpo);
        var detalhes = documento.RootElement.GetProperty("errors").EnumerateArray()
            .Select(erro => erro.GetProperty("detail").GetString());
        Assert.Contains(detalhes, detalhe => detalhe!.Contains("'a\uFFFDb'", StringComparison.Ordinal));
    }
}
