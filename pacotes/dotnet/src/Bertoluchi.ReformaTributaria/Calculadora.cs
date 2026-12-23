using System.Buffers;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Resposta no formato do serviço oficial.</summary>
/// <param name="Status">Status HTTP.</param>
/// <param name="Corpo">Corpo JSON.</param>
public sealed record RespostaDeServico(int Status, string Corpo);

/// <summary>Calculadora da Reforma Tributária; segura para uso por várias threads.</summary>
public sealed partial class Calculadora
{
    internal const int LimiteDeCorpo = 4 * 1024 * 1024;
    internal const int LimiteDeProfundidade = 32;

    private static readonly Dictionary<string, Action<Nucleo, Objeto, Utf8JsonWriter>> Atendidas = new(StringComparer.Ordinal)
    {
        ["/api/calculadora/pedagio"] = Pedagio.Calcular,
        ["/api/calculadora/base-calculo/base-calculo-unificada"] = BaseCalculoUnificada.Calcular,
        ["/api/calculadora/base-calculo/base-calculo-unificada-nfse"] = BaseCalculoNfse.Calcular,
        ["/api/calculadora/base-calculo/cbs-ibs-mercadorias"] = BaseCalculoMercadorias.Cibs,
        ["/api/calculadora/base-calculo/is-mercadorias"] = BaseCalculoMercadorias.Is,
        [Motor.RegimeGeral.Rota] = Motor.RegimeGeral.Calcular,
    };

    private readonly Nucleo _nucleo;

    /// <summary>Usa os dados oficiais embutidos.</summary>
    public Calculadora() => _nucleo = Nucleo.Padrao;

    /// <summary>Usa outro nucleo.json, para atualizar a base sem trocar de versão.</summary>
    /// <param name="nucleoJson">Conteúdo do nucleo.json.</param>
    public Calculadora(string nucleoJson) => _nucleo = new Nucleo(nucleoJson);

    /// <summary>Rotas aceitas por Executar.</summary>
    public static IReadOnlyCollection<string> Rotas => [.. Atendidas.Keys, Motor.Observabilidade.Rota, .. Motor.SimplesServico.Rotas];

    /// <summary>Modo compatível: rota e corpo JSON do serviço oficial, com o mesmo status e corpo.</summary>
    /// <param name="rota">Caminho da rota oficial.</param>
    /// <param name="corpoJson">Corpo da requisição.</param>
    public RespostaDeServico Executar(string rota, string corpoJson)
    {
        ArgumentNullException.ThrowIfNull(rota);
        ArgumentNullException.ThrowIfNull(corpoJson);
        var nome = NomeDaRota(rota);
        rota = "/api/calculadora/" + nome;
        if (!Atendidas.ContainsKey(rota) && rota != Motor.Observabilidade.Rota && !Motor.SimplesServico.Atende(rota))
        {
            return Falha(rota, ErroDeCalculo.NaoPrevisto("Rota não encontrada: " + nome, 404, "Rota não encontrada"));
        }

        try
        {
            return Tratar(rota, corpoJson.StartsWith('\uFEFF') ? corpoJson[1..] : corpoJson);
        }
        catch (ErroDeCalculo erro)
        {
            return Falha(rota, erro);
        }
    }

    internal static bool AcimaDoLimite(string corpo, int limite) =>
        corpo.Length > limite || Encoding.UTF8.GetByteCount(corpo) > limite;

    private static string NomeDaRota(string rota)
    {
        foreach (var prefixo in (string[])["/", "api/", "calculadora/"])
        {
            if (rota.StartsWith(prefixo, StringComparison.Ordinal))
            {
                rota = rota[prefixo.Length..];
            }
        }

        return rota;
    }

    private RespostaDeServico Tratar(string rota, string corpoJson)
    {
        try
        {
            if (Motor.SimplesServico.Atende(rota))
            {
                return Motor.SimplesServico.Executar(_nucleo, rota, corpoJson, LimiteDeCorpo, LimiteDeProfundidade);
            }

            if (AcimaDoLimite(corpoJson, LimiteDeCorpo))
            {
                throw ErroDeCalculo.NaoPrevisto("JSON parse error: Corpo da requisição grande demais");
            }

            if (rota is Motor.RegimeGeral.Rota or Motor.Observabilidade.Rota)
            {
                Motor.Corpo.Conferir(rota, corpoJson, LimiteDeProfundidade);
            }

            using var documento = JsonDocument.Parse(corpoJson, new JsonDocumentOptions { MaxDepth = LimiteDeProfundidade });
            if (documento.RootElement.ValueKind != JsonValueKind.Object)
            {
                throw ErroDeCalculo.NaoPrevisto("JSON parse error: o corpo deve ser um objeto");
            }

            var entrada = new Objeto(documento.RootElement, "", new Validacao());
            return Atendidas.TryGetValue(rota, out var tratar)
                ? new RespostaDeServico(200, Json.Escrever(s => tratar(_nucleo, entrada, s)))
                : Motor.Observabilidade.Executar(_nucleo, entrada);
        }
        catch (JsonException)
        {
            throw ErroDeCalculo.NaoPrevisto("JSON parse error: documento malformado");
        }
        catch (DivideByZeroException erro)
        {
            throw ErroDeCalculo.NaoPrevisto(erro.Message, 500);
        }
        catch (InvalidOperationException)
        {
            throw ErroDeCalculo.NaoPrevisto("JSON parse error: texto inválido");
        }
    }

    internal static RespostaDeServico Falha(string rota, ErroDeCalculo erro) => new(erro.Status, Json.Escrever(s =>
    {
        s.WriteStartObject();
        if (Motor.SimplesServico.Atende(rota))
        {
            var leitura = erro.Status == 400;
            s.WriteString("type", "http://localhost/errors/" + (leitura ? "mensagem-incompreensivel" : erro.Caminho));
            s.WriteString("title", leitura ? "Mensagem incompreensível" : erro.Titulo);
            s.WriteNumber("status", erro.Status);
            s.WriteString("detail", erro.Mensagem);
            s.WriteString("instance", rota);
        }
        else
        {
            if (erro.Mensagem.Length > 0)
            {
                s.WriteString("detail", erro.Mensagem);
            }

            s.WriteString("instance", rota);
            s.WriteNumber("status", erro.Status);
            s.WriteString("title", erro.Titulo);
            s.WriteString("type", "http://localhost/errors/" + erro.Caminho);
        }

        s.WriteEndObject();
    }));
}

internal static class Json
{
    private static readonly JsonWriterOptions Opcoes = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static string Escrever(Action<Utf8JsonWriter> conteudo)
    {
        var saida = new ArrayBufferWriter<byte>();
        using (var escritor = new Utf8JsonWriter(saida, Opcoes))
        {
            conteudo(escritor);
        }

        return Encoding.UTF8.GetString(saida.WrittenSpan);
    }

    public static void Numero(this Utf8JsonWriter s, string nome, DecimalExato? valor)
    {
        s.WritePropertyName(nome);
        if (valor is { } v)
        {
            s.WriteRawValue(v.ToString());
        }
        else
        {
            s.WriteNullValue();
        }
    }
}
