using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Testes;

public class EstadoDesconhecidoTestes
{
    [Fact]
    public void Base_propria_com_estado_de_item_desconhecido_e_recusada()
    {
        using var fluxo = typeof(Calculadora).Assembly.GetManifestResourceStream("nucleo.json")!;
        var nucleo = JsonNode.Parse(fluxo)!;
        nucleo["erros"]!["problemas"]![0]!["estado"] = "OUTRO_ESTADO";

        var erro = Assert.Throws<ErroDeCalculo>(() => new Calculadora(nucleo.ToJsonString()));

        Assert.Equal(500, erro.Status);
        Assert.Contains("OUTRO_ESTADO", erro.Message, StringComparison.Ordinal);
        Assert.IsType<JsonException>(erro.InnerException);
    }
}
