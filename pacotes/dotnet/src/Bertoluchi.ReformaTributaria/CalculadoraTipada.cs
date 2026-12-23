using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;
using Bertoluchi.ReformaTributaria.Motor.Observabilidade;
using Bertoluchi.ReformaTributaria.Motor.Pedagio;
using Bertoluchi.ReformaTributaria.Motor.RegimeGeral;
using Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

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
    /// <summary>Calcula uma operação do regime geral, com no máximo 2000 itens.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public Roc Calcular(Operacao operacao) => CalcularPeloLeitorDeJson(
        CalculoGeral.Rota,
        operacao,
        ContextoTipado.Oficial.Operacao,
        CalculoGeral.Calcular);

    /// <summary>Calcula item a item, apontando os erros de cada um; no máximo 2000 itens.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <exception cref="ErroDeCalculo">A operação inteira foi recusada.</exception>
    public Observacao Observar(Operacao operacao) => CalcularPeloLeitorDeJson(
        ObservacaoDoRegimeGeral.Rota,
        operacao,
        ContextoTipado.Oficial.Operacao,
        ObservacaoDoRegimeGeral.Calcular);

    /// <summary>Calcula CBS e IBS do pedágio por trecho, com no máximo 2000 trechos.</summary>
    /// <param name="operacao">Operação de pedágio.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public PedagioCalculado CalcularPedagio(OperacaoDePedagio operacao) => CalcularPeloLeitorDeJson(
        CalculoDoPedagio.Rota,
        operacao,
        ContextoTipado.Oficial.OperacaoDePedagio,
        CalculoDoPedagio.Calcular);

    /// <summary>Calcula as bases unificadas de NF-e e NFC-e.</summary>
    /// <param name="entrada">Componentes do documento.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseUnificadaCalculada CalcularBase(EntradaBaseUnificada entrada) => CalcularPeloLeitorDeJson(
        BaseUnificada.Rota,
        entrada,
        ContextoTipado.Oficial.EntradaBaseUnificada,
        BaseUnificada.Calcular);

    /// <summary>Calcula as bases unificadas de NFS-e, com no máximo 2000 documentos.</summary>
    /// <param name="entrada">Componentes do documento.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseNfseCalculada CalcularBase(EntradaBaseNfse entrada) => CalcularPeloLeitorDeJson(
        BaseDaNfse.Rota,
        entrada,
        ContextoTipado.Oficial.EntradaBaseNfse,
        BaseDaNfse.Calcular);

    /// <summary>Calcula a base de CBS e IBS sobre mercadorias.</summary>
    /// <param name="entrada">Valores da mercadoria.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseMercadoriaCalculada CalcularBase(EntradaBaseCbsIbsMercadorias entrada) => CalcularPeloLeitorDeJson(
        BaseDeMercadorias.RotaCbsIbs,
        entrada,
        ContextoTipado.Oficial.EntradaBaseCbsIbsMercadorias,
        BaseDeMercadorias.CalcularCbsIbs);

    /// <summary>Calcula a base do Imposto Seletivo sobre mercadorias.</summary>
    /// <param name="entrada">Valores da mercadoria.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    public BaseMercadoriaCalculada CalcularBase(EntradaBaseSeletivoMercadorias entrada) => CalcularPeloLeitorDeJson(
        BaseDeMercadorias.RotaSeletivo,
        entrada,
        ContextoTipado.Oficial.EntradaBaseSeletivoMercadorias,
        BaseDeMercadorias.CalcularSeletivo);

    /// <summary>Calcula IBS e CBS do Simples Nacional, com no máximo 2000 itens.</summary>
    /// <param name="operacao">Operação com os itens.</param>
    /// <param name="apuracao">Se o motor resolve as alíquotas ou se elas vêm na entrada.</param>
    /// <exception cref="ErroDeCalculo">Entrada ou regra recusada.</exception>
    /// <exception cref="ArgumentOutOfRangeException">Apuração fora dos valores de Apuracao.</exception>
    public SimplesCalculado CalcularSimplesNacional(
        OperacaoDoSimples operacao, Apuracao apuracao = Apuracao.Assistida)
    {
        ArgumentNullException.ThrowIfNull(operacao);
        var rota = apuracao switch
        {
            Apuracao.Assistida => CalculoDaOperacao.Assistido,
            Apuracao.NaoAssistida => CalculoDaOperacao.NaoAssistido,
            _ => throw new ArgumentOutOfRangeException(nameof(apuracao)),
        };
        var corpo = JsonSerializer.Serialize(operacao, ContextoTipado.Oficial.OperacaoDoSimples);
        return SemPrefixoDeLeitura(() => CalcularSimples(rota, corpo));
    }

    private TSaida CalcularPeloLeitorDeJson<TEntrada, TSaida>(
        string rota,
        TEntrada entrada,
        JsonTypeInfo<TEntrada> tipoDaEntrada,
        Func<Nucleo, ObjetoDeEntrada, TSaida> calculo)
    {
        ArgumentNullException.ThrowIfNull(entrada);
        var corpo = JsonSerializer.Serialize(entrada, tipoDaEntrada);
        return SemPrefixoDeLeitura(() => CalcularObjeto(rota, corpo, calculo));
    }

    private static TSaida SemPrefixoDeLeitura<TSaida>(Func<TSaida> calculo)
    {
        try
        {
            return calculo();
        }
        catch (ErroDeCalculo erro) when (erro.FalaDaLeitura)
        {
            throw erro.SemPrefixoDeLeitura();
        }
    }
}
