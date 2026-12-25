namespace Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;

internal static class BaseDaNfse
{
    public const string Rota = "/api/calculadora/base-calculo/base-calculo-unificada-nfse";

    private const long RegimeQueMantemACotaDoParceiro = 3;
    private const string CotaDoParceiro = "9";
    private const string AjusteComDescricao = "199";
    private const string ErroDoRegime = "EXXX-REGAP";

    private sealed record BasesDaNfse(DecimalExato? Rg, DecimalExato? Sn);

    public static BaseNfseCalculada Calcular(Nucleo nucleo, ObjetoDeEntrada entrada)
    {
        var nfse = LeituraDaNfse.Ler(entrada);
        if (nfse.EmLocacao && nfse.Locacao is null)
        {
            throw nucleo.CampoInvalido("Campo locacao obrigatório quando situacao é locacao9903");
        }

        var avisos = new List<string>();
        var erros = new List<ErroDaBase>();
        ValidarRegime(nfse, erros);
        var ajustes = FiltrarAjustes(nfse.Ajustes, avisos, erros);
        var bases = nfse.Opcao == OpcaoDoSimples.Mei
            ? DispensarMei(nfse, avisos, erros)
            : CalcularBases(nfse, ajustes, avisos, erros);
        return new BaseNfseCalculada { Avisos = avisos, BaseRG = bases.Rg, BaseSN = bases.Sn, Erros = erros };
    }

    private static ErroDaBase Erro(string codigo, string mensagem) => new() { Codigo = codigo, Mensagem = mensagem };

    private static void ValidarRegime(NfseInformada nfse, List<ErroDaBase> erros)
    {
        if (nfse.OptanteDoSimples && nfse.Regime is null)
        {
            erros.Add(Erro(ErroDoRegime, "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional"));
        }

        if (nfse.Opcao == OpcaoDoSimples.NaoOptante && nfse.Regime is not null)
        {
            erros.Add(Erro(ErroDoRegime, "Campo regApIBSCBSSN proibido para não optante do Simples Nacional"));
        }

        if (nfse.Opcao is OpcaoDoSimples.Mei or OpcaoDoSimples.MicroOuPequenaEmpresa && nfse.EmLocacao)
        {
            erros.Add(Erro("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional"));
        }
    }

    private static List<AjusteInformado> FiltrarAjustes(
        List<AjusteInformado?> informados, List<string> avisos, List<ErroDaBase> erros)
    {
        var validos = new List<AjusteInformado>();
        foreach (var ajuste in informados)
        {
            if (ajuste is null)
            {
                throw ErroDeCalculo.Interno(
                    "Cannot invoke \"br.gov.serpro.rtc.api.model.input.basecalculo.DocumentoAjusteNfseInput"
                    + ".getTpAjusteBC()\" because \"doc\" is null");
            }

            if (ajuste.Tipo is not ("101" or "102" or "103" or "104" or "105" or AjusteComDescricao or CotaDoParceiro))
            {
                avisos.Add($"Tipo de ajuste '{ajuste.Tipo}' desconhecido: documento ignorado");
            }
            else if (ajuste.Tipo == AjusteComDescricao && ConversaoDeValor.SoEspacos(ajuste.Descricao))
            {
                erros.Add(Erro("LEIAUTE-XTP", "Campo xTpAjusteBC obrigatório para tipo de ajuste 199"));
            }
            else
            {
                validos.Add(ajuste);
            }
        }

        return validos;
    }

    private static BasesDaNfse DispensarMei(NfseInformada nfse, List<string> avisos, List<ErroDaBase> erros)
    {
        avisos.Add("E1302: Operação MEI: bases de cálculo não aplicáveis");
        if (nfse.Ajustes.Count > 0)
        {
            erros.Add(Erro("E0436", "Documentos de ajuste não são permitidos para MEI"));
        }

        return new BasesDaNfse(null, null);
    }

    private static BasesDaNfse CalcularBases(
        NfseInformada nfse, List<AjusteInformado> ajustes, List<string> avisos, List<ErroDaBase> erros)
    {
        var deducao = nfse.EmLocacao ? default : Somar(ajustes, cotaDoParceiro: false);
        if (deducao.Sinal > 0 && deducao >= nfse.Servico)
        {
            erros.Add(Erro(
                "E1534",
                $"Soma dos ajustes ({deducao.ComEscala(2).TextoSimples()}) excede ou iguala o valor do serviço "
                + $"({nfse.Servico.ComEscala(2).TextoSimples()})"));
        }

        AvisarSobreLocacao(nfse, avisos);
        var bases = new BasesDaNfse(BaseDoRegimeGeral(nfse, deducao), BaseDoSimples(nfse, ajustes, deducao));
        if (nfse.Opcao == OpcaoDoSimples.Pendente)
        {
            avisos.Add("Optante pendente: cálculo realizado com ressalva");
        }

        ApontarBaseNegativa("RG", bases.Rg, erros);
        ApontarBaseNegativa("SN", bases.Sn, erros);
        return bases;
    }

    private static void AvisarSobreLocacao(NfseInformada nfse, List<string> avisos)
    {
        if (nfse.EmLocacao && nfse.Ajustes.Count > 0)
        {
            avisos.Add("Documentos de ajuste ignorados em contexto de locação de imóveis");
        }

        if (!nfse.EmLocacao && nfse.Locacao is not null)
        {
            avisos.Add("Grupo locacao ignorado fora de contexto de locação de imóveis");
        }
    }

    private static DecimalExato ReceitaLiquida(NfseInformada nfse) => nfse.LocacaoEmApuracao is { } locacao
        ? locacao.Quinhao(locacao.Total) - locacao.Quinhao(locacao.Desconto)
        : nfse.Servico - nfse.Desconto;

    private static DecimalExato BaseDoRegimeGeral(NfseInformada nfse, DecimalExato deducao)
    {
        var issqn = nfse.Ano < Vigencia.AnoDoFimDoIcmsIss ? nfse.Issqn : default;
        var exclusoes = nfse.LocacaoEmApuracao is { } locacao
            ? locacao.Quinhao(locacao.Ajustes)
            : deducao + issqn;
        var pisECofins = nfse.Ano < Vigencia.AnoDoFimDoPisCofins ? nfse.Pis + nfse.Cofins : default;
        return (ReceitaLiquida(nfse) - exclusoes - pisECofins).ComEscala(2);
    }

    private static DecimalExato? BaseDoSimples(
        NfseInformada nfse, List<AjusteInformado> ajustes, DecimalExato deducao)
    {
        if (!nfse.OptanteDoSimples || nfse.Regime is null)
        {
            return null;
        }

        var baseDoSimples = ReceitaLiquida(nfse) - deducao;
        if (nfse.Situacao == SituacaoDaNfse.SalaoParceiro && nfse.Regime != RegimeQueMantemACotaDoParceiro)
        {
            baseDoSimples -= Somar(ajustes, cotaDoParceiro: true);
        }

        return baseDoSimples.ComEscala(2);
    }

    private static DecimalExato Somar(List<AjusteInformado> ajustes, bool cotaDoParceiro) => ajustes
        .Where(ajuste => (ajuste.Tipo == CotaDoParceiro) == cotaDoParceiro)
        .Aggregate(DecimalExato.Zero, (soma, ajuste) => soma + ajuste.Valor);

    private static void ApontarBaseNegativa(string regime, DecimalExato? valor, List<ErroDaBase> erros)
    {
        if (valor is { Sinal: < 0 } negativa)
        {
            erros.Add(Erro("BASE-NEGATIVA", $"Base de cálculo {regime} negativa: {negativa.TextoSimples()}"));
        }
    }
}
