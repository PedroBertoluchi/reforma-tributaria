using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using Bertoluchi.ReformaTributaria.Motor;
using Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;
using Bertoluchi.ReformaTributaria.Motor.Observabilidade;
using Bertoluchi.ReformaTributaria.Motor.Pedagio;
using Bertoluchi.ReformaTributaria.Motor.RegimeGeral;
using Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Resposta no formato do serviço oficial.</summary>
/// <param name="Status">Status HTTP.</param>
/// <param name="Corpo">Corpo JSON.</param>
public sealed record RespostaDeServico(int Status, string Corpo);

/// <summary>Calculadora da Reforma Tributária; segura para uso por várias threads.</summary>
public sealed partial class Calculadora
{
    private static readonly Dictionary<string, Func<Nucleo, ObjetoDeEntrada, string>> Atendidas =
        new(StringComparer.Ordinal)
    {
        [CalculoDoPedagio.Rota] = Serializado(CalculoDoPedagio.Calcular, ContextoTipado.Oficial.PedagioCalculado),
        [BaseUnificada.Rota] = Serializado(BaseUnificada.Calcular, ContextoTipado.Oficial.BaseUnificadaCalculada),
        [BaseDaNfse.Rota] = Serializado(BaseDaNfse.Calcular, ContextoTipado.Oficial.BaseNfseCalculada),
        [BaseDeMercadorias.RotaCbsIbs] =
            Serializado(BaseDeMercadorias.CalcularCbsIbs, ContextoTipado.Oficial.BaseMercadoriaCalculada),
        [BaseDeMercadorias.RotaSeletivo] =
            Serializado(BaseDeMercadorias.CalcularSeletivo, ContextoTipado.Oficial.BaseMercadoriaCalculada),
        [CalculoGeral.Rota] = Serializado(CalculoGeral.Calcular, ContextoTipado.Oficial.Roc),
        [ObservacaoDoRegimeGeral.Rota] =
            Serializado(ObservacaoDoRegimeGeral.Calcular, ContextoTipado.Oficial.Observacao),
    };

    private readonly Nucleo _nucleo;

    /// <summary>Usa os dados oficiais embutidos.</summary>
    public Calculadora() => _nucleo = Nucleo.Padrao;

    /// <summary>Usa outro nucleo.json, para atualizar a base sem trocar de versão.</summary>
    /// <param name="nucleoJson">Conteúdo do nucleo.json.</param>
    /// <exception cref="ErroDeCalculo">
    /// Base sem tabela ou coluna exigida, com linha incompleta, com valor de tipo errado ou sem as exceções e os
    /// problemas da base embutida.
    /// </exception>
    public Calculadora(string nucleoJson) => _nucleo = Nucleo.Proprio(nucleoJson);

    /// <summary>Rotas aceitas por Executar.</summary>
    public static IReadOnlyCollection<string> Rotas => [.. Atendidas.Keys, .. CalculoDaOperacao.Rotas];

    /// <summary>Modo compatível: rota e corpo JSON do serviço oficial, com o mesmo status e corpo.</summary>
    /// <param name="rota">Caminho da rota oficial.</param>
    /// <param name="corpoJson">Corpo da requisição.</param>
    public RespostaDeServico Executar(string rota, string corpoJson)
    {
        ArgumentNullException.ThrowIfNull(rota);
        ArgumentNullException.ThrowIfNull(corpoJson);
        var nome = NomeDaRota(rota);
        var caminho = "/api/calculadora/" + nome;
        if (!Atende(caminho))
        {
            var naoEncontrada = ErroDeCalculo.NaoPrevisto("Rota não encontrada: " + nome, 404, "Rota não encontrada");
            return ProblemaDeServico.Responder(caminho, naoEncontrada);
        }

        try
        {
            var corpo = corpoJson.StartsWith('\uFEFF') ? corpoJson[1..] : corpoJson;
            var json = CalcularEmJson(caminho, LeituraDoCorpo.SemSurrogateSolto(corpo));
            return new RespostaDeServico(200, json);
        }
        catch (ErroDeCalculo erro)
        {
            return ProblemaDeServico.Responder(caminho, erro);
        }
    }

    private static Func<Nucleo, ObjetoDeEntrada, string> Serializado<TSaida>(
        Func<Nucleo, ObjetoDeEntrada, TSaida> calculo, JsonTypeInfo<TSaida> tipo) =>
        (nucleo, entrada) => JsonSerializer.Serialize(calculo(nucleo, entrada), tipo);

    private static bool Atende(string caminho) =>
        Atendidas.ContainsKey(caminho) || CalculoDaOperacao.Atende(caminho);

    private static string NomeDaRota(string rota)
    {
        var nome = rota;
        foreach (var prefixo in (string[])["/", "api/", "calculadora/"])
        {
            if (nome.StartsWith(prefixo, StringComparison.Ordinal))
            {
                nome = nome[prefixo.Length..];
            }
        }

        return nome;
    }

    private string CalcularEmJson(string rota, string corpo)
    {
        if (!CalculoDaOperacao.Atende(rota))
        {
            return CalcularObjeto(rota, corpo, Atendidas[rota]);
        }

        return JsonSerializer.Serialize(CalcularSimples(rota, corpo), ContextoTipado.Oficial.SimplesCalculado);
    }

    private SimplesCalculado CalcularSimples(string rota, string corpo)
    {
        try
        {
            return TraducaoDeFalhas.Traduzir(corpo, () => CalculoDaOperacao.Calcular(_nucleo, rota, corpo));
        }
        catch (ErroDeCalculo erro) when (erro.Status == 400)
        {
            throw erro.ComoMensagemIncompreensivel();
        }
    }

    private TSaida CalcularObjeto<TSaida>(
        string rota, string corpo, Func<Nucleo, ObjetoDeEntrada, TSaida> calculo) =>
        TraducaoDeFalhas.Traduzir(corpo, () =>
        {
            if (LeituraDoCorpo.AcimaDoLimite(corpo))
            {
                throw ErroDeCalculo.DeLeitura("Corpo da requisição grande demais");
            }

            if (rota is CalculoGeral.Rota or ObservacaoDoRegimeGeral.Rota)
            {
                ConferenciaDoCorpo.Conferir(rota, corpo);
            }

            var opcoes = new JsonDocumentOptions { MaxDepth = LeituraDoCorpo.LimiteDeProfundidade };
            using var documento = JsonDocument.Parse(corpo, opcoes);
            if (documento.RootElement.ValueKind != JsonValueKind.Object)
            {
                throw ErroDeCalculo.DeLeitura("o corpo deve ser um objeto");
            }

            return calculo(_nucleo, new ObjetoDeEntrada(documento.RootElement, "", new Validacao()));
        });
}
