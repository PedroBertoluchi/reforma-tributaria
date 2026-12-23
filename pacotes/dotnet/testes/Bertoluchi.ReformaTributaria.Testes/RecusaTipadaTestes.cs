using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class RecusaTipadaTestes
{
    private const string SimplesAssistido = "/api/calculadora/observabilidade/simples-nacional";
    private const int ItensAlemDoTeto = 2001;

    [Fact]
    public void Teto_de_itens_do_simples_tem_o_mesmo_titulo_nos_dois_modos()
    {
        var calculadora = new Calculadora();
        var operacao = new OperacaoDoSimples
        {
            Itens = [.. Enumerable.Repeat(new ItemDoSimples(), ItensAlemDoTeto)],
        };
        var corpo = "{\"itens\":[" + string.Join(',', Enumerable.Repeat("{}", ItensAlemDoTeto)) + "]}";
        using var problema = JsonDocument.Parse(calculadora.Executar(SimplesAssistido, corpo).Corpo);

        var erro = Assert.Throws<ErroDeCalculo>(() => calculadora.CalcularSimplesNacional(operacao));

        Assert.Equal("Mensagem incompreensível", erro.Titulo);
        Assert.Equal(problema.RootElement.GetProperty("title").GetString(), erro.Titulo);
        Assert.Equal("mensagem-incompreensivel", erro.Caminho);
        Assert.Equal("Quantidade de itens acima do limite", erro.Message);
    }

    [Fact]
    public void Apuracao_fora_do_dominio_e_recusada() =>
        Assert.Throws<ArgumentOutOfRangeException>(
            "apuracao",
            () => new Calculadora().CalcularSimplesNacional(new OperacaoDoSimples(), (Apuracao)7));
}
