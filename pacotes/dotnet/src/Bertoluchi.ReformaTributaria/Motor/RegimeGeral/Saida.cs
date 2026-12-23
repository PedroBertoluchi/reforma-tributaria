using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class Saida
{
    public static JsonObject Objeto(params (string Nome, JsonNode? Valor)[] campos)
    {
        var objeto = new JsonObject();
        foreach (var (nome, valor) in campos)
        {
            if (valor is not null)
            {
                objeto.Add(nome, valor);
            }
        }

        return objeto;
    }

    public static JsonArray Lista(IEnumerable<JsonNode> itens) => new([.. itens]);

    public static JsonNode Texto(string valor) => JsonValue.Create(valor)!;

    public static JsonNode Numero(long valor) => JsonValue.Create(valor);

    public static JsonNode Moeda(DecimalExato v) => Texto(v.ComEscala(2).TextoSimples());

    public static JsonNode Aliquota(DecimalExato v)
    {
        var r = v.ComEscala(4).Enxuto();
        return Texto((r.Escala < 2 ? r.ComEscala(2) : r).TextoSimples());
    }

    public static JsonNode Quantidade(DecimalExato v) =>
        Texto(v.ComEscala(v.Enxuto().Escala <= 0 ? 0 : 4).TextoSimples());
}
