using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class TraducaoDeFalhas
{
    public static TSaida Traduzir<TSaida>(string corpo, Func<TSaida> calculo)
    {
        try
        {
            return calculo();
        }
        catch (JsonException erro)
        {
            throw ErroDeCalculo.DeLeitura("documento malformado", erro);
        }
        catch (DivideByZeroException erro)
        {
            throw ErroDeCalculo.Interno(erro.Message, erro);
        }
        catch (InvalidOperationException erro) when (TemTextoIlegivel(corpo))
        {
            throw ErroDeCalculo.DeLeitura("texto inválido", erro);
        }
    }

    private static bool TemTextoIlegivel(string corpo)
    {
        var opcoes = new JsonReaderOptions { MaxDepth = LeituraDoCorpo.LimiteDeProfundidade };
        var leitor = new Utf8JsonReader(Encoding.UTF8.GetBytes(corpo), opcoes);
        while (leitor.Read())
        {
            if (leitor.TokenType is JsonTokenType.String or JsonTokenType.PropertyName && !Legivel(ref leitor))
            {
                return true;
            }
        }

        return false;
    }

    private static bool Legivel(ref Utf8JsonReader leitor)
    {
        try
        {
            _ = leitor.GetString();
            return true;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }
}
