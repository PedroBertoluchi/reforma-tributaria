using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class Corpo
{
    private const string Tipo = "br.gov.serpro.rtc.api.model.input.OperacaoInput";

    private const string Assinatura =
        "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ROCDomain> br.gov.serpro.rtc.api.controller.CalculadoraTributoController.calcularTributos(br.gov.serpro.rtc.api.model.input.OperacaoInput)";

    private const string AssinaturaDaObservabilidade =
        "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ObservabilidadeROCDomain> br.gov.serpro.rtc.api.controller.ObservabilidadeController.calcularTributosObservabilidade(br.gov.serpro.rtc.api.model.input.OperacaoInput)";

    public static void Conferir(string rota, string corpo, int profundidade)
    {
        if (string.IsNullOrWhiteSpace(corpo))
        {
            throw Ausente(rota);
        }

        var opcoes = new JsonReaderOptions { MaxDepth = profundidade };
        var leitor = new Utf8JsonReader(Encoding.UTF8.GetBytes(corpo), false, new JsonReaderState(opcoes));
        var abertos = new Stack<string>();
        JsonTokenType? primeiro = null;
        while (leitor.Read())
        {
            primeiro ??= leitor.TokenType;
            if (leitor.TokenType is JsonTokenType.StartObject or JsonTokenType.StartArray)
            {
                abertos.Push(leitor.TokenType == JsonTokenType.StartObject ? "Object" : "Array");
            }
            else if (leitor.TokenType is JsonTokenType.EndObject or JsonTokenType.EndArray)
            {
                abertos.Pop();
            }
        }

        if (abertos.Count > 0)
        {
            using var inteiro = TentarLer(corpo, profundidade);
            if (inteiro is null)
            {
                throw Leitura($"Unexpected end-of-input within/between {abertos.Peek()} entries");
            }
        }

        if (primeiro == JsonTokenType.StartObject)
        {
            return;
        }

        using var documento = JsonDocument.Parse(corpo, new JsonDocumentOptions { MaxDepth = profundidade });
        var raiz = documento.RootElement;
        throw raiz.ValueKind switch
        {
            JsonValueKind.Null => Ausente(rota),
            JsonValueKind.Array => Leitura($"Cannot deserialize value of type `{Tipo}` from Array value (token `JsonToken.START_ARRAY`)"),
            JsonValueKind.String => Leitura(
                $"Cannot construct instance of `{Tipo}` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('{raiz.GetString()}')"),
            _ => Leitura($"Cannot deserialize value of type `{Tipo}`"),
        };
    }

    private static JsonDocument? TentarLer(string corpo, int profundidade)
    {
        try
        {
            return JsonDocument.Parse(corpo, new JsonDocumentOptions { MaxDepth = profundidade });
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static ErroDeCalculo Leitura(string mensagem) => ErroDeCalculo.NaoPrevisto("JSON parse error: " + mensagem);

    private static ErroDeCalculo Ausente(string rota) => ErroDeCalculo.NaoPrevisto(
        "Required request body is missing: public " + (rota == Observabilidade.Rota ? AssinaturaDaObservabilidade : Assinatura));
}
