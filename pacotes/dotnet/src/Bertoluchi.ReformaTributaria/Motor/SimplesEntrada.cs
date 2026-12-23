using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesItem(
    int? Numero,
    string? Atividade,
    string? Classificacao,
    string? BaseCalculo,
    string? Seletivo,
    string? Ncm,
    string? Nbs,
    string? PIbs,
    string? PCbs,
    string? TribIssqn,
    string? TpRetIssqn,
    string? TpBm,
    bool Nulo = false);

internal sealed record SimplesPar(string? PCbs, string? PIbs);

internal sealed record SimplesAnexo(SimplesPar Par, SimplesPar? SemRedistribuicao);

internal sealed record SimplesEfetivas(bool? FatorR, bool Impedimento, IReadOnlyList<(string Sigla, SimplesAnexo Anexo)> Anexos);

internal sealed record SimplesOperacao(
    string? Id,
    string? Versao,
    string? Data,
    string? TpDoc,
    string? Crt,
    string? TpRegime,
    string? OpSimpNac,
    string? RegApIbsCbs,
    string? RegApTrib,
    string? TpEnteGov,
    SimplesEfetivas? Efetivas,
    IReadOnlyList<SimplesItem>? Itens);

internal static class SimplesEntrada
{
    private const string Pacote = "br.gov.serpro.rtc.api.simplesnacional.";
    private const int ItensMaximos = 2000;

    private static readonly (string Sigla, bool ComIss)[] Anexos = [("I", false), ("II", false), ("III", true), ("IV", true), ("V", true)];

    private static ErroDeCalculo Leitura(string mensagem) => ErroDeCalculo.NaoPrevisto("JSON parse error: " + mensagem);

    private static ErroDeCalculo Invalido(string tipo, string nome) => Leitura($"Cannot deserialize value of type `{tipo}` ({nome})");

    public static SimplesOperacao Ler(string corpo, bool assistido, int limiteDeCorpo, int limiteDeProfundidade)
    {
        var (metodo, classe) = assistido
            ? ("calcularTributosSimplesNacional", "OperacaoSimplesInput")
            : ("calcularTributosSimplesNacionalNaoAssistido", "OperacaoSimplesNaoAssistidaInput");
        var tipo = Pacote + "model.input." + classe;
        var ausente = ErroDeCalculo.NaoPrevisto(
            $"Required request body is missing: public org.springframework.http.ResponseEntity<{Pacote}model.output.ObservabilidadeSimplesDomain> {Pacote}controller.SimplesNacionalController.{metodo}({tipo})");
        if (Calculadora.AcimaDoLimite(corpo, limiteDeCorpo))
        {
            throw Leitura("Corpo da requisição grande demais");
        }

        if (string.IsNullOrWhiteSpace(corpo))
        {
            throw ausente;
        }

        var leitor = new Utf8JsonReader(Encoding.UTF8.GetBytes(corpo), new JsonReaderOptions { MaxDepth = limiteDeProfundidade });
        using var documento = JsonDocument.ParseValue(ref leitor);
        var o = documento.RootElement;
        return o.ValueKind switch
        {
            JsonValueKind.Object => Operacao(o, assistido),
            JsonValueKind.Null => throw ausente,
            JsonValueKind.Array => throw Leitura($"Cannot deserialize value of type `{tipo}` from Array value (token `JsonToken.START_ARRAY`)"),
            JsonValueKind.String => throw Leitura(
                $"Cannot construct instance of `{tipo}` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('{o.GetString()}')"),
            _ => throw Leitura($"Cannot deserialize value of type `{tipo}`"),
        };
    }

    private static string? Texto(JsonElement o, string nome) => Objeto.Convertido<string>(o, nome, v => v.ValueKind switch
    {
        JsonValueKind.String => v.GetString(),
        JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => v.GetRawText(),
        _ => throw Invalido("java.lang.String", nome),
    });

    private static JsonElement? Filho(JsonElement o, string nome) => Objeto.Convertido<JsonElement?>(o, nome, v =>
        v.ValueKind == JsonValueKind.Object ? v : throw Invalido("java.lang.Object", nome));

    private static bool? Logico(JsonElement o, string nome) => Objeto.Convertido<bool?>(o, nome, v =>
    {
        if (v.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            return v.GetBoolean();
        }

        if (v.ValueKind == JsonValueKind.Number && v.GetRawText().AsSpan().IndexOfAny('.', 'e', 'E') < 0)
        {
            return v.GetRawText().AsSpan().IndexOfAnyInRange('1', '9') >= 0;
        }

        return v.ValueKind == JsonValueKind.String
            ? v.GetString()!.Trim() switch
            {
                "" or "null" => null,
                "true" or "True" or "TRUE" => true,
                "false" or "False" or "FALSE" => false,
                _ => throw Invalido("java.lang.Boolean", nome),
            }
            : throw Invalido("java.lang.Boolean", nome);
    });

    private static string? Apelido(JsonElement o, string nome, string outro)
    {
        string? ultimo = null;
        foreach (var p in o.EnumerateObject())
        {
            if (p.NameEquals(nome) || p.NameEquals(outro))
            {
                ultimo = p.Name;
            }
        }

        return ultimo is null ? null : Texto(o, ultimo);
    }

    private static SimplesItem Item(JsonElement o)
    {
        var numero = (int?)new Objeto(o, "", new Validacao()).Inteiro("numero");

        return new SimplesItem(
            numero,
            Texto(o, "cAtivSN"),
            Texto(o, "cClassTrib"),
            Texto(o, "baseCalculo"),
            Texto(o, "valorImpostoSeletivo"),
            Apelido(o, "ncm", "NCM"),
            Apelido(o, "nbs", "NBS"),
            Texto(o, "pIBSSN"),
            Texto(o, "pCBSSN"),
            Texto(o, "tribISSQN"),
            Texto(o, "tpRetISSQN"),
            Texto(o, "tpBM"));
    }

    private static SimplesPar Par(JsonElement o) => new(Texto(o, "pCBSSN"), Texto(o, "pIBSSN"));

    private static SimplesEfetivas Efetivas(JsonElement o)
    {
        var fatorR = Logico(o, "fatorR");
        var impedimento = Logico(o, "impedimentoSublimite") == true;
        var anexos = new List<(string, SimplesAnexo)>();
        foreach (var (sigla, comIss) in Anexos)
        {
            if (Filho(o, "anexo" + sigla) is not { } a)
            {
                continue;
            }

            var sem = comIss && Filho(a, "semRedistribuicaoISS") is { } s ? Par(s) : null;
            anexos.Add((sigla, new SimplesAnexo(Par(a), sem)));
        }

        return new SimplesEfetivas(fatorR, impedimento, anexos);
    }

    private static List<SimplesItem>? Itens(JsonElement o)
    {
        if (Objeto.Convertido<JsonElement?>(o, "itens", static v =>
            v.ValueKind == JsonValueKind.Array ? v : throw Invalido("java.util.ArrayList", "itens")) is not { } v)
        {
            return null;
        }

        return v.EnumerateArray().Select(i => i.ValueKind switch
        {
            JsonValueKind.Null => new SimplesItem(null, null, null, null, null, null, null, null, null, null, null, null, true),
            JsonValueKind.Object => Item(i),
            _ => throw Invalido("java.lang.Object", "itens"),
        }).ToList();
    }

    private static SimplesOperacao Operacao(JsonElement o, bool assistido)
    {
        if (Objeto.Total(o, "itens") > ItensMaximos)
        {
            throw Leitura("Quantidade de itens acima do limite");
        }

        var itens = Itens(o);
        var efetivas = !assistido && Filho(o, "aliquotasEfetivas") is { } e ? Efetivas(e) : null;
        return new SimplesOperacao(
            Texto(o, "id"),
            Texto(o, "versao"),
            Texto(o, "data"),
            Texto(o, "tpDoc"),
            Texto(o, "CRT"),
            Texto(o, "tpRegimeIBSCBS"),
            Texto(o, "opSimpNac"),
            Texto(o, "regApIBSCBSSN"),
            Texto(o, "regApTribSN"),
            Texto(o, "tpEnteGov"),
            efetivas,
            itens);
    }
}
