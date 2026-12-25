using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;

internal static class OpcaoDoSimples
{
    public const long NaoOptante = 1;
    public const long Mei = 2;
    public const long MicroOuPequenaEmpresa = 3;
    public const long Pendente = 4;
}

internal static class SituacaoDaNfse
{
    public const string Comum = "comum";
    public const string SalaoParceiro = "salaoParceiro";
    public const string LocacaoDeImoveis = "locacao9903";
}

internal sealed record AjusteInformado(string? Tipo, DecimalExato Valor, string? Descricao);

internal sealed record LocacaoInformada(
    DecimalExato Total, DecimalExato Desconto, DecimalExato Ajustes, DecimalExato Participacao)
{
    public DecimalExato Quinhao(DecimalExato valor) => Participacao.MoverPontoEsquerda(2) * valor;
}

internal sealed record NfseInformada
{
    public required long Ano { get; init; }

    public required long Opcao { get; init; }

    public required long? Regime { get; init; }

    public required string Situacao { get; init; }

    public required List<AjusteInformado?> Ajustes { get; init; }

    public required LocacaoInformada? Locacao { get; init; }

    public required DecimalExato Servico { get; init; }

    public required DecimalExato Desconto { get; init; }

    public required DecimalExato Issqn { get; init; }

    public required DecimalExato Pis { get; init; }

    public required DecimalExato Cofins { get; init; }

    public bool EmLocacao => Situacao == SituacaoDaNfse.LocacaoDeImoveis;

    public LocacaoInformada? LocacaoEmApuracao => EmLocacao ? Locacao : null;

    public bool OptanteDoSimples => Opcao >= OpcaoDoSimples.MicroOuPequenaEmpresa;
}

internal static class LeituraDaNfse
{
    private static readonly string[] Situacoes =
        [SituacaoDaNfse.Comum, SituacaoDaNfse.SalaoParceiro, SituacaoDaNfse.LocacaoDeImoveis];

    public static NfseInformada Ler(ObjetoDeEntrada entrada)
    {
        var ano = entrada.Inteiro(CamposDaEntrada.AnoFatoGerador);
        var opcao = LerCodigo(
            entrada, CamposDaEntrada.SituacaoDoSimples, "OpcaoSimplesNacional", OpcaoDoSimples.Pendente);
        var regime = LerCodigo(entrada, CamposDaEntrada.RegimeDoIbsCbs, "RegimeApuracaoIbsCbsSN", 3);
        var situacao = LerSituacao(entrada);
        entrada.Obrigatorio(CamposDaEntrada.AnoFatoGerador, ano);
        entrada.Obrigatorio(CamposDaEntrada.SituacaoDoSimples, opcao);
        entrada.Obrigatorio(CamposDaEntrada.Situacao, situacao);
        if (entrada.Total(CamposDaEntrada.Documentos) > Nucleo.LimiteDeItens)
        {
            throw ErroDeCalculo.DeLeitura("Lista de documentos inválida");
        }

        var ajustes = (entrada.Lista(CamposDaEntrada.Documentos) ?? []).Select(LerAjuste).ToList();
        var locacao = entrada.Filho(CamposDaEntrada.Locacao) is { } grupo ? LerLocacao(grupo) : null;
        var servico = entrada.Numero(CamposDaEntrada.ValorDoServico) ?? default;
        var desconto = entrada.Numero(CamposDaEntrada.DescontoDoServico) ?? default;
        var issqn = entrada.Numero(CamposDaEntrada.IssDaNota) ?? default;
        var pis = entrada.Numero(CamposDaEntrada.PisDaNota) ?? default;
        var cofins = entrada.Numero(CamposDaEntrada.CofinsDaNota) ?? default;
        entrada.Validacao.Concluir();
        return new NfseInformada
        {
            Ano = ano!.Value,
            Opcao = opcao!.Value,
            Regime = regime,
            Situacao = situacao!,
            Ajustes = ajustes,
            Locacao = locacao,
            Servico = servico,
            Desconto = desconto,
            Issqn = issqn,
            Pis = pis,
            Cofins = cofins,
        };
    }

    private static long? LerCodigo(ObjetoDeEntrada entrada, string campo, string tipo, long maximo) =>
        entrada.Converter<long?>(campo, valor =>
        {
            var codigo = ConversaoDeValor.ConverterInteiro(valor, "int", false);
            return codigo >= 1 && codigo <= maximo
                ? codigo
                : throw ErroDeCalculo.DeLeitura(string.Create(
                    CultureInfo.InvariantCulture,
                    $"Cannot construct instance of `br.gov.serpro.rtc.api.model.input.basecalculo.enumeration.{tipo}`, "
                    + $"problem: Código inválido para {tipo}: {codigo}"));
        });

    private static string? LerSituacao(ObjetoDeEntrada entrada) =>
        entrada.Converter<string>(CamposDaEntrada.Situacao, static valor =>
        {
            const string Tipo = "br.gov.serpro.rtc.api.model.input.basecalculo.enumeration.SituacaoOperacaoNfse";
            var inteiro = valor.ValueKind == JsonValueKind.Number
                && valor.GetRawText().AsSpan().IndexOfAny('.', 'e', 'E') < 0;
            if (!inteiro && valor.ValueKind != JsonValueKind.String)
            {
                throw ErroDeCalculo.DeLeitura($"Cannot deserialize value of type `{Tipo}`");
            }

            var texto = inteiro ? valor.GetRawText() : ConversaoDeValor.Aparar(valor.GetString()!);
            var posicao = inteiro && texto == "-0" ? "0" : texto;
            for (var i = 0; i < Situacoes.Length; i++)
            {
                if (i.ToString(CultureInfo.InvariantCulture) == posicao || (!inteiro && Situacoes[i] == texto))
                {
                    return Situacoes[i];
                }
            }

            throw ErroDeCalculo.DeLeitura(
                $"Cannot deserialize value of type `{Tipo}` from String \"{texto}\": "
                + $"not one of the values accepted for Enum class: [{string.Join(", ", Situacoes)}]");
        });

    private static AjusteInformado? LerAjuste(ObjetoDeEntrada documento)
    {
        if (documento.Nulo)
        {
            return null;
        }

        var tipo = documento.Texto(CamposDaEntrada.TipoDeAjuste);
        if (ConversaoDeValor.SoEspacos(tipo))
        {
            documento.Recusar(CamposDaEntrada.TipoDeAjuste, "não deve estar em branco");
        }

        var valor = documento.NaoNegativo(CamposDaEntrada.ValorDoAjuste);
        documento.Obrigatorio(CamposDaEntrada.ValorDoAjuste, valor);
        return new AjusteInformado(tipo, valor ?? default, documento.Texto(CamposDaEntrada.DescricaoDoAjuste));
    }

    private static LocacaoInformada LerLocacao(ObjetoDeEntrada locacao)
    {
        DecimalExato Ler(string campo)
        {
            var valor = locacao.NaoNegativo(campo);
            locacao.Obrigatorio(campo, valor);
            return valor ?? default;
        }

        return new LocacaoInformada(
            Ler(CamposDaEntrada.TotalDaLocacao),
            Ler(CamposDaEntrada.DescontoDaLocacao),
            Ler(CamposDaEntrada.AjustesDaLocacao),
            Ler(CamposDaEntrada.ParticipacaoNaLocacao));
    }
}
