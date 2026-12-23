using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

namespace Bertoluchi.ReformaTributaria;

[JsonSerializable(typeof(Operacao))]
[JsonSerializable(typeof(OperacaoDePedagio))]
[JsonSerializable(typeof(EntradaBaseUnificada))]
[JsonSerializable(typeof(EntradaBaseNfse))]
[JsonSerializable(typeof(EntradaBaseCbsIbsMercadorias))]
[JsonSerializable(typeof(EntradaBaseSeletivoMercadorias))]
[JsonSerializable(typeof(OperacaoDoSimples))]
[JsonSerializable(typeof(Roc))]
[JsonSerializable(typeof(Observacao))]
[JsonSerializable(typeof(PedagioCalculado))]
[JsonSerializable(typeof(BaseUnificadaCalculada))]
[JsonSerializable(typeof(BaseNfseCalculada))]
[JsonSerializable(typeof(BaseMercadoriaCalculada))]
[JsonSerializable(typeof(SimplesCalculado))]
[JsonSerializable(typeof(IReadOnlyList<Violacao>))]
internal sealed partial class ContextoTipado : JsonSerializerContext
{
    public static ContextoTipado Oficial { get; } = new(new JsonSerializerOptions
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    });
}

public sealed partial class Calculadora
{
    private const string Base = "/api/calculadora/base-calculo/";

    /// <summary>Calcula uma operação do regime geral.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public Roc Calcular(Operacao operacao) =>
        Tipado(Motor.RegimeGeral.Rota, operacao, ContextoTipado.Oficial.Operacao, ContextoTipado.Oficial.Roc);

    /// <summary>Calcula item a item, apontando os erros de cada um.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <exception cref="ErroDeCalculo">A operação inteira foi recusada.</exception>
    public Observacao Observar(Operacao operacao) =>
        Tipado(Motor.Observabilidade.Rota, operacao, ContextoTipado.Oficial.Operacao, ContextoTipado.Oficial.Observacao);

    /// <summary>Calcula CBS e IBS do pedágio por trecho.</summary>
    /// <param name="operacao">Operação de pedágio.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public PedagioCalculado CalcularPedagio(OperacaoDePedagio operacao) => Tipado(
        "/api/calculadora/pedagio", operacao, ContextoTipado.Oficial.OperacaoDePedagio, ContextoTipado.Oficial.PedagioCalculado);

    /// <summary>Calcula as bases unificadas de NF-e e NFC-e.</summary>
    /// <param name="entrada">Componentes do documento.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseUnificadaCalculada CalcularBase(EntradaBaseUnificada entrada) => Tipado(
        Base + "base-calculo-unificada",
        entrada,
        ContextoTipado.Oficial.EntradaBaseUnificada,
        ContextoTipado.Oficial.BaseUnificadaCalculada);

    /// <summary>Calcula as bases unificadas de NFS-e.</summary>
    /// <param name="entrada">Componentes do documento.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseNfseCalculada CalcularBase(EntradaBaseNfse entrada) => Tipado(
        Base + "base-calculo-unificada-nfse",
        entrada,
        ContextoTipado.Oficial.EntradaBaseNfse,
        ContextoTipado.Oficial.BaseNfseCalculada);

    /// <summary>Calcula a base de CBS e IBS sobre mercadorias.</summary>
    /// <param name="entrada">Valores da mercadoria.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseMercadoriaCalculada CalcularBase(EntradaBaseCbsIbsMercadorias entrada) => Tipado(
        Base + "cbs-ibs-mercadorias",
        entrada,
        ContextoTipado.Oficial.EntradaBaseCbsIbsMercadorias,
        ContextoTipado.Oficial.BaseMercadoriaCalculada);

    /// <summary>Calcula a base do Imposto Seletivo sobre mercadorias.</summary>
    /// <param name="entrada">Valores da mercadoria.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseMercadoriaCalculada CalcularBase(EntradaBaseSeletivoMercadorias entrada) => Tipado(
        Base + "is-mercadorias",
        entrada,
        ContextoTipado.Oficial.EntradaBaseSeletivoMercadorias,
        ContextoTipado.Oficial.BaseMercadoriaCalculada);

    /// <summary>Calcula IBS e CBS do Simples Nacional.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <param name="apuracao">Se o motor resolve as alíquotas ou se elas vêm na entrada.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public SimplesCalculado CalcularSimplesNacional(OperacaoDoSimples operacao, Apuracao apuracao = Apuracao.Assistida) => Tipado(
        Motor.SimplesServico.Rotas[apuracao == Apuracao.Assistida ? 0 : 1],
        operacao,
        ContextoTipado.Oficial.OperacaoDoSimples,
        ContextoTipado.Oficial.SimplesCalculado);

    private TSaida Tipado<TEntrada, TSaida>(
        string rota, TEntrada entrada, JsonTypeInfo<TEntrada> tipoDaEntrada, JsonTypeInfo<TSaida> tipoDaSaida)
    {
        ArgumentNullException.ThrowIfNull(entrada);
        var resposta = Tratar(rota, JsonSerializer.Serialize(entrada, tipoDaEntrada));
        if (resposta.Status != 200)
        {
            throw Recusa(resposta);
        }

        try
        {
            return JsonSerializer.Deserialize(resposta.Corpo, tipoDaSaida)!;
        }
        catch (JsonException)
        {
            throw ErroDeCalculo.NaoPrevisto("Saída fora do formato esperado", 500);
        }
    }

    private static ErroDeCalculo Recusa(RespostaDeServico resposta)
    {
        using var documento = JsonDocument.Parse(resposta.Corpo);
        var raiz = documento.RootElement;
        string Texto(string nome) => raiz.TryGetProperty(nome, out var v) ? v.GetString() ?? "" : "";
        var tipo = Texto("type");
        return new ErroDeCalculo("", Texto("detail"), resposta.Status, Texto("title"), tipo[(tipo.LastIndexOf('/') + 1)..])
        {
            Erros = raiz.TryGetProperty("errors", out var erros)
                ? erros.Deserialize(ContextoTipado.Oficial.IReadOnlyListViolacao)!
                : [],
        };
    }
}
