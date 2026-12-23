using Bertoluchi.ReformaTributaria.Blazor;

namespace Bertoluchi.ReformaTributaria.Blazor.Testes;

public class CalculoRealizadoTestes
{
    private const string Detalhe = """
        {"entrada":{"id":"caso"},"saida":{"objetos":[]},
         "resumo":{"total":"10.50","percentual":"10.50","cbs":"10.40","ibsEstado":"0.05",
         "ibsMunicipio":"0.05","seletivo":"0.00","simulacao":true}}
        """;

    [Fact]
    public void Le_o_detalhe_do_evento()
    {
        var calculo = CalculoRealizado.Ler(Detalhe);

        Assert.NotNull(calculo);
        Assert.Equal(new ResumoDoCalculo("10.50", "10.50", "10.40", "0.05", "0.05", "0.00", true), calculo.Resumo);
        Assert.Equal("caso", calculo.Entrada.GetProperty("id").GetString());
        Assert.Equal(0, calculo.Saida.GetProperty("objetos").GetArrayLength());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("nada")]
    [InlineData("[]")]
    [InlineData("{}")]
    [InlineData("""{"resumo":1}""")]
    public void Recusa_o_que_nao_e_um_calculo(string? detalhe) => Assert.Null(CalculoRealizado.Ler(detalhe));

    [Fact]
    public void Recusa_detalhe_grande_demais()
    {
        var detalhe = Detalhe + new string(' ', CalculoRealizado.TamanhoMaximo);

        Assert.Null(CalculoRealizado.Ler(detalhe));
    }

    [Fact]
    public void Mede_o_limite_em_bytes_e_nao_em_caracteres()
    {
        var detalhe = "{\"resumo\":{},\"entrada\":\"" + new string('é', CalculoRealizado.TamanhoMaximo / 2) + "\"}";

        Assert.True(detalhe.Length < CalculoRealizado.TamanhoMaximo);
        Assert.Null(CalculoRealizado.Ler(detalhe));
    }

    [Fact]
    public void Aceita_detalhe_no_limite()
    {
        var folga = CalculoRealizado.TamanhoMaximo - System.Text.Encoding.UTF8.GetByteCount(Detalhe);
        var detalhe = Detalhe + new string(' ', folga);

        Assert.NotNull(CalculoRealizado.Ler(detalhe));
    }

    [Fact]
    public void Avisa_quando_o_detalhe_foi_cortado()
    {
        var calculo = CalculoRealizado.Ler("""{"resumo":{"total":"217.43"},"detalheCortado":true}""")!;

        Assert.True(calculo.DetalheCortado);
        Assert.Equal("217.43", calculo.Resumo.Total);
        Assert.Equal(System.Text.Json.JsonValueKind.Undefined, calculo.Entrada.ValueKind);
        Assert.Equal(System.Text.Json.JsonValueKind.Undefined, calculo.Saida.ValueKind);
        Assert.False(CalculoRealizado.Ler(Detalhe)!.DetalheCortado);
    }

    [Fact]
    public void Recusa_profundidade_exagerada()
    {
        var detalhe = "{\"resumo\":{},\"saida\":" + new string('[', 64) + new string(']', 64) + "}";

        Assert.Null(CalculoRealizado.Ler(detalhe));
    }

    [Fact]
    public void Campo_longo_ou_de_outro_tipo_vira_texto_vazio()
    {
        var detalhe = "{\"resumo\":{\"total\":\"" + new string('1', 65) + "\",\"cbs\":10.4,\"simulacao\":\"true\"}}";

        var resumo = CalculoRealizado.Ler(detalhe)!.Resumo;

        Assert.Equal(string.Empty, resumo.Total);
        Assert.Equal(string.Empty, resumo.Cbs);
        Assert.False(resumo.Simulacao);
    }

    [Theory]
    [InlineData('\uD800')]
    [InlineData('\uDC00')]
    public void Surrogate_solto_cru_nao_derruba_a_leitura(char solto)
    {
        var calculo = CalculoRealizado.Ler("{\"resumo\":{\"total\":\"" + solto + "\"}}")!;

        Assert.Equal("\uFFFD", calculo.Resumo.Total);
    }

    [Theory]
    [InlineData("{\"resumo\":{\"total\":\"\\ud800\"}}")]
    [InlineData("{\"resumo\":{},\"\\ud800\":1}")]
    public void Surrogate_solto_escapado_nao_derruba_a_leitura(string detalhe) =>
        Assert.Null(Record.Exception(() => CalculoRealizado.Ler(detalhe)));
}
