using System.Text;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor.Observabilidade;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class ConferenciaDoCorpo
{
    private const string Tipo = "br.gov.serpro.rtc.api.model.input.OperacaoInput";

    private const string Assinatura =
        "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ROCDomain> "
        + "br.gov.serpro.rtc.api.controller.CalculadoraTributoController.calcularTributos(" + Tipo + ")";

    private const string AssinaturaDaObservabilidade =
        "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ObservabilidadeROCDomain> "
        + "br.gov.serpro.rtc.api.controller.ObservabilidadeController.calcularTributosObservabilidade("
        + Tipo + ")";

    private static readonly JsonDocumentOptions Opcoes = new() { MaxDepth = LeituraDoCorpo.LimiteDeProfundidade };

    public static void Conferir(string rota, string corpo)
    {
        if (string.IsNullOrWhiteSpace(corpo))
        {
            throw Ausente(rota);
        }

        if (ConferirFechamento(corpo) == JsonTokenType.StartObject)
        {
            return;
        }

        using var documento = JsonDocument.Parse(corpo, Opcoes);
        var raiz = documento.RootElement;
        throw raiz.ValueKind == JsonValueKind.Null ? Ausente(rota) : LeituraDoCorpo.RaizInvalida(raiz, Tipo);
    }

    private static JsonTokenType? ConferirFechamento(string corpo)
    {
        var opcoes = new JsonReaderOptions { MaxDepth = LeituraDoCorpo.LimiteDeProfundidade };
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
            using var inteiro = TentarLer(corpo);
            if (inteiro is null)
            {
                throw ErroDeCalculo.DeLeitura($"Unexpected end-of-input within/between {abertos.Peek()} entries");
            }
        }

        return primeiro;
    }

    private static JsonDocument? TentarLer(string corpo)
    {
        try
        {
            return JsonDocument.Parse(corpo, Opcoes);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static ErroDeCalculo Ausente(string rota) => LeituraDoCorpo.CorpoAusente(
        rota == ObservacaoDoRegimeGeral.Rota ? AssinaturaDaObservabilidade : Assinatura);
}
