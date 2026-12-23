using System.Globalization;
using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record DocumentoFiscal(string Id, string Tipo, string Sigla, string Normalizada, bool NcmZero);

internal sealed record ContextoDaOperacao
{
    public required Nucleo Nucleo { get; init; }

    public required string Data { get; init; }

    public required string CodigoDaUf { get; init; }

    public required string Municipio { get; init; }

    public required byte? Ente { get; init; }

    public required long? TipoDeDocumento { get; init; }

    public required DocumentoFiscal? Documento { get; init; }

    public required DecimalExato? Redutor { get; init; }

    public BaseDeDados Tabelas => Nucleo.Base;

    public static ContextoDaOperacao Abrir(Nucleo nucleo, OperacaoLida operacao)
    {
        var tabelas = nucleo.Base;
        var codigoDaUf = CodigoDaUfDaOperacao(nucleo, operacao);
        var data = operacao.Data ?? throw tabelas.ErroDoModelo("DataFatoGeradorNaoInformada", "padrao");
        var documento = operacao.TipoDocumento is { } tipo
            ? LerDocumento(tabelas, tipo.ToString(CultureInfo.InvariantCulture), data)
            : null;
        var ente = operacao.Compra?.Ente;
        return new ContextoDaOperacao
        {
            Nucleo = nucleo,
            Data = data,
            CodigoDaUf = codigoDaUf,
            Municipio = operacao.Municipio.ToString(CultureInfo.InvariantCulture),
            Ente = ente,
            TipoDeDocumento = operacao.TipoDocumento,
            Documento = documento,
            Redutor = ente is null ? DecimalExato.Zero : RedutorDeCompraVigente(tabelas, data),
        };
    }

    public OperacaoDoRoc? MontarOperacao(OperacaoLida operacao) =>
        operacao.Compra is { Ente: { } ente } compra
            ? new OperacaoDoRoc
            {
                GCompraGov = new CompraGovernamentalDoRoc
                {
                    TpEnteGov = ente,
                    PRedutor = ExigirRedutor().EmAliquota(),
                    TpOperGov = compra.TipoOperacao,
                },
            }
            : null;

    public DecimalExato ExigirRedutor() =>
        Redutor ?? throw ErroDeCalculo.Interno("Redutor de compra governamental não encontrada.");

    private static string CodigoDaUfDaOperacao(Nucleo nucleo, OperacaoLida operacao)
    {
        var tabelas = nucleo.Base;
        var codigo = operacao.Municipio.ToString(CultureInfo.InvariantCulture);
        var sigla = operacao.Uf ?? SiglaDaUfDoMunicipio(tabelas, codigo);
        var estado = tabelas.Ufs.Primeira(sigla.ToUpperInvariant()) ?? throw tabelas.Erro("UfNaoEncontrada", sigla);
        nucleo.ValidarMunicipio(codigo, sigla, estado.Codigo);
        return estado.Codigo;
    }

    private static string SiglaDaUfDoMunicipio(BaseDeDados tabelas, string municipio)
    {
        var codigoDaUf = tabelas.Municipios.Primeira(municipio)?.Uf;
        return tabelas.Ufs.Todas.FirstOrDefault(unidade => unidade.Codigo == codigoDaUf)?.Sigla
            ?? throw tabelas.Erro("MunicipioNaoEncontrado", municipio);
    }

    private static DecimalExato? RedutorDeCompraVigente(BaseDeDados tabelas, string data) =>
        tabelas.RedutoresDeCompraGovernamental.Vigentes(data).FirstOrDefault()?.Valor;

    private static DocumentoFiscal LerDocumento(BaseDeDados tabelas, string tipo, string data)
    {
        var lido = tabelas.TiposDfe.Vigente(tipo, data) ?? throw tabelas.Erro("TipoDfeNaoEncontrado", tipo, data);
        return lido.PossuiTratamento
            ? new DocumentoFiscal(
                lido.Id, tipo, lido.Sigla, RegraDeNomenclatura.SiglaNormalizada(lido.Sigla), lido.PermiteNcmZero)
            : throw tabelas.Erro("TipoDfeNaoTratado", tipo, lido.Sigla);
    }
}
