using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Testes;

public class Unidade
{
    private const string Unificada = "/api/calculadora/base-calculo/base-calculo-unificada";

    [Theory]
    [InlineData("2.345", 2, "2.34")]
    [InlineData("2.355", 2, "2.36")]
    [InlineData("-2.345", 2, "-2.34")]
    [InlineData("-2.355", 2, "-2.36")]
    [InlineData("-0.005", 2, "0.00")]
    public void Arredonda_para_o_par(string valor, int casas, string esperado) =>
        Assert.Equal(esperado, DecimalExato.Ler(valor).ComEscala(casas).ToString());

    [Theory]
    [InlineData("1.0", "1.00")]
    [InlineData("0.00", "0")]
    [InlineData("0E+3", "0.000")]
    [InlineData("-2.50", "-2.5")]
    [InlineData("-1E+2", "-100.0")]
    public void Igualdade_e_pelo_valor(string um, string outro)
    {
        var (esquerda, direita) = (DecimalExato.Ler(um), DecimalExato.Ler(outro));

        Assert.True(esquerda == direita);
        Assert.False(esquerda != direita);
        Assert.Equal(esquerda.GetHashCode(), direita.GetHashCode());
        Assert.Single(new HashSet<DecimalExato> { esquerda, direita });
    }

    [Fact]
    public void Igualdade_com_inteiro_e_decimal_ignora_as_casas()
    {
        var (zero, nove) = (DecimalExato.Ler("0.00"), DecimalExato.Ler("9.00"));

        Assert.True(zero == 0);
        Assert.True(nove == 9m);
        Assert.Equal("9.00", nove.ToString());
    }

    [Theory]
    [InlineData("1", "3", "0.3333333333333333333333333333333333")]
    [InlineData("-2", "3", "-0.6666666666666666666666666666666667")]
    [InlineData("1.00", "4", "0.25")]
    [InlineData("100", "1", "100")]
    public void Divide_com_34_digitos(string dividendo, string divisor, string esperado) =>
        Assert.Equal(esperado, (DecimalExato.Ler(dividendo) / DecimalExato.Ler(divisor)).ToString());

    [Theory]
    [InlineData("954.50", "954.50")]
    [InlineData("-0.01", "-0.01")]
    [InlineData("0.00", "0.00")]
    [InlineData("1E+3", "1000")]
    [InlineData("1.00000000000000000000000000000000", "1.0000000000000000000000000000")]
    [InlineData("79228162514264337593543950335", "79228162514264337593543950335")]
    [InlineData("-79228162514264337593543950335.0", "-79228162514264337593543950335")]
    public void Vira_decimal_mantendo_as_casas(string valor, string esperado)
    {
        var exato = DecimalExato.Ler(valor);
        Assert.Equal(esperado, exato.ParaDecimal().ToString(CultureInfo.InvariantCulture));
        Assert.Equal(exato.ParaDecimal(), (decimal)exato);
    }

    [Theory]
    [InlineData("79228162514264337593543950336")]
    [InlineData("0.00000000000000000000000000001")]
    [InlineData("0.3333333333333333333333333333333333")]
    [InlineData("1E+999")]
    public void Que_nao_cabe_em_decimal_gera_erro_claro(string valor)
    {
        var erro = Assert.Throws<OverflowException>(() => DecimalExato.Ler(valor).ParaDecimal());
        Assert.Contains("não cabe em decimal", erro.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("nada", "nada")]
    [InlineData("/api/calculadora/nada", "nada")]
    [InlineData("calculadora/base-calculo/nada", "base-calculo/nada")]
    public void Rota_desconhecida_devolve_404(string rota, string nome)
    {
        var resposta = new Calculadora().Executar(rota, "{}");
        Assert.Equal(404, resposta.Status);
        Assert.Equal(
            $"{{\"detail\":\"Rota não encontrada: {nome}\",\"instance\":\"/api/calculadora/{nome}\","
                + "\"status\":404,\"title\":\"Rota não encontrada\","
                + "\"type\":\"http://localhost/errors/erro-de-sistema-nao-previsto\"}",
            resposta.Corpo);
    }

    [Theory]
    [InlineData("{\"anoFatoGerador\":")]
    [InlineData("[1]")]
    [InlineData("{\"anoFatoGerador\":\"texto\"}")]
    [InlineData("{\"anoFatoGerador\":1e999999999}")]
    [InlineData("{\"anoFatoGerador\":{}}")]
    [InlineData("{\"natureza\":\"\\ud800\"}")]
    public void Entrada_hostil_vira_erro_400(string corpo) =>
        Assert.Equal(400, new Calculadora().Executar(Unificada, corpo).Status);

    [Fact]
    public void Entrada_grande_ou_profunda_vira_erro_400()
    {
        var calculadora = new Calculadora();
        var profundo = "{\"a\":" + new string('[', 100_000) + new string(']', 100_000) + "}";
        var numero = "{\"vProd\":" + new string('9', 10_000) + "}";
        var grande = "{\"a\":\"" + new string('x', 5_000_000) + "\"}";
        string[] hostis = [profundo, numero, grande];
        Assert.All(hostis, c => Assert.Equal(400, calculadora.Executar(Unificada, c).Status));
    }

    [Fact]
    public void Campo_repetido_vale_o_ultimo()
    {
        var resposta = new Calculadora().Executar(
            Unificada, "{\"anoFatoGerador\":2026,\"tipoDocumento\":55,\"natureza\":\"BEM\",\"vProd\":1,\"vProd\":2}");
        Assert.Contains("\"baseRG\":2.00", resposta.Corpo, StringComparison.Ordinal);
    }
}
