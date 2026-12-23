using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class SimplesServico
{
    private const string Assistido = "/api/calculadora/observabilidade/simples-nacional";
    private const string NaoAssistido = Assistido + "/nao-assistido";

    public static IReadOnlyList<string> Rotas { get; } = [Assistido, NaoAssistido];

    public static bool Atende(string rota) => rota is Assistido or NaoAssistido;

    public static RespostaDeServico Executar(Nucleo nucleo, string rota, string corpo, int limiteDeCorpo, int limiteDeProfundidade)
    {
        var assistido = rota == Assistido;
        var entrada = SimplesEntrada.Ler(corpo, assistido, limiteDeCorpo, limiteDeProfundidade);
        var preparo = new SimplesPreparacao(nucleo.Base, SimplesCatalogo.Embutido, entrada);
        var contexto = assistido ? preparo.Assistido() : preparo.NaoAssistido();
        if (contexto is null)
        {
            return Resposta(422, Recusa(rota, preparo.Erros));
        }

        return entrada.Itens?.Any(i => i.Nulo) == true
            ? throw ErroDeCalculo.NaoPrevisto(
                "Cannot invoke \"br.gov.serpro.rtc.api.simplesnacional.model.input.ItemSimplesInput.numero()\" because \"item\" is null", 500)
            : Resposta(200, Montar(entrada, contexto));
    }

    private static RespostaDeServico Resposta(int status, JsonObject corpo) => new(status, Json.Escrever(s => corpo.WriteTo(s)));

    private static JsonObject Recusa(string rota, JsonArray erros) => new()
    {
        ["type"] = "about:blank",
        ["title"] = "Erros no processamento do cálculo do Simples Nacional",
        ["status"] = 422,
        ["detail"] = FormattableString.Invariant($"O cálculo contém {erros.Count} erro(s)."),
        ["instance"] = rota,
        ["errors"] = erros,
    };

    private static JsonObject Montar(SimplesOperacao entrada, SimplesContexto contexto)
    {
        var processados = (entrada.Itens ?? [])
            .Select((item, i) => new SimplesProcessamento(contexto, item, i).Processar())
            .ToList();
        var oper = new JsonObject();
        var comVocabulario = contexto.Vocabulario is not null;
        Incluir(oper, "data", entrada.Data);
        Incluir(oper, "tpDoc", entrada.TpDoc);
        Incluir(oper, "CRT", entrada.Crt);
        Incluir(oper, "tpRegimeIBSCBS", entrada.TpRegime);
        Incluir(oper, "opSimpNac", comVocabulario ? entrada.OpSimpNac : null);
        Incluir(oper, "regApIBSCBSSN", comVocabulario ? entrada.RegApIbsCbs : null);
        Incluir(oper, "regApTribSN", comVocabulario ? entrada.RegApTrib : null);
        Incluir(oper, "tpEnteGov", entrada.TpEnteGov);
        Incluir(oper, "regimeApuracao", comVocabulario ? contexto.Regime.S("cd") : null);

        var saida = new JsonObject { ["oper"] = oper };
        if (contexto.Linhas is { } linhas)
        {
            saida["resolucaoAliquotas"] = new JsonObject
            {
                ["fatorR"] = linhas.FatorR,
                ["indSublimite"] = linhas.Impedimento,
                ["itens"] = new JsonArray(processados.Where(p => p.Resolucao is not null).Select(p => (JsonNode?)p.Resolucao).ToArray()),
                ["avisos"] = new JsonArray(contexto.Avisos.Select(a => (JsonNode?)JsonValue.Create(a)).ToArray()),
            };
        }

        var ordenados = processados.OrderBy(p => p.Numero).ToList();
        saida["objetos"] = new JsonArray(ordenados.Select(p => (JsonNode?)p.Objeto).ToArray());
        if (SimplesConta.Totalizar(ordenados.Select(p => p.Tributos).OfType<SimplesTributos>().ToList()) is { } total)
        {
            saida["total"] = total;
        }

        return saida;
    }

    private static void Incluir(JsonObject destino, string nome, string? valor)
    {
        if (valor is not null)
        {
            destino[nome] = valor;
        }
    }
}
