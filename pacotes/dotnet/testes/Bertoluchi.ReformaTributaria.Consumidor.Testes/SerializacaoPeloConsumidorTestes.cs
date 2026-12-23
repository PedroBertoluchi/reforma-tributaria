using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

namespace Bertoluchi.ReformaTributaria.Consumidor.Testes;

[JsonSerializable(typeof(Operacao))]
[JsonSerializable(typeof(Roc))]
[JsonSerializable(typeof(OperacaoDoSimples))]
[JsonSerializable(typeof(SimplesCalculado))]
[JsonSerializable(typeof(SeletivoDoItem))]
internal sealed partial class ContextoDoConsumidor : JsonSerializerContext;

public class SerializacaoPeloConsumidorTestes
{
    private static T IdaEVolta<T>(T valor, JsonTypeInfo<T> tipo)
    {
        var texto = JsonSerializer.Serialize(valor, tipo);
        var lido = JsonSerializer.Deserialize(texto, tipo)!;
        Assert.Equal(texto, JsonSerializer.Serialize(lido, tipo));
        return lido;
    }

    [Fact]
    public void Regime_geral_passa_pelo_contexto_do_consumidor()
    {
        var operacao = new Operacao
        {
            Id = "1",
            Versao = "1.0.0",
            DhFatoGerador = "2026-05-05T10:00:00-03:00",
            Municipio = 4314902,
            Uf = "RS",
            Itens = [new ItemDaOperacao { Numero = 1, Cst = "000", CClassTrib = "000001", BaseCalculo = 1000.00m }],
        };

        var roc = new Calculadora().Calcular(IdaEVolta(operacao, ContextoDoConsumidor.Default.Operacao));
        var relido = IdaEVolta(roc, ContextoDoConsumidor.Default.Roc);

        Assert.Equal("9.00", relido.Objetos[0].TribCalc.IBSCBS.GIBSCBS!.GCBS.VCBS.ToString());
    }

    [Fact]
    public void Simples_passa_pelo_contexto_do_consumidor()
    {
        const string json = """
            {"id":"1","versao":"2.0.0","data":"2027-03-15","tpDoc":55,"CRT":1,"itens":[
            {"numero":1,"cAtivSN":"01","cClassTrib":"000001","baseCalculo":"1000.00","valorImpostoSeletivo":"0.00",
            "pIBSSN":"1.25","pCBSSN":"2.75","NCM":"22030000"}]}
            """;

        var operacao = JsonSerializer.Deserialize(json, ContextoDoConsumidor.Default.OperacaoDoSimples)!;
        var calculado = new Calculadora().CalcularSimplesNacional(
            IdaEVolta(operacao, ContextoDoConsumidor.Default.OperacaoDoSimples));
        var relido = IdaEVolta(calculado, ContextoDoConsumidor.Default.SimplesCalculado);

        Assert.Equal("22030000", operacao.Itens![0].Ncm);
        Assert.Equal("27.50", relido.Objetos[0].TribCalc!.VCBSSN.ToString());
    }

    [Fact]
    public void Resposta_do_seletivo_guarda_os_valores_pelo_tipo_devolvido()
    {
        var data = new DateOnly(2027, 12, 15);
        var tipo = ContextoDoConsumidor.Default.SeletivoDoItem;
        var calculadora = new Calculadora();

        var cerveja = IdaEVolta(calculadora.Seletivo("22030000", data)!, tipo);
        var carro = IdaEVolta(calculadora.Seletivo("87032100", data)!, tipo);

        Assert.Equal("4.2", Assert.IsType<AliquotaDoSeletivo>(cerveja).AdValorem.ToString());
        Assert.NotEmpty(Assert.IsType<SemPercentualFixo>(carro).Texto);
    }
}
