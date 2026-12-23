using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class ConferenciaDoRegime(OperacaoInformada operacao, RecusasDaOperacao recusas)
{
    private const string MeiForaDoEvento = "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.";
    private const string RegimeNormalPuro =
        "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.";

    private sealed record CampoDoOptante(string? Valor, string Campo, string Codigo, string Regra);

    public void ConferirAssistida()
    {
        if (LerCrt() is not { } crt || !LerTipoDeRegime(out var tipo))
        {
            return;
        }

        if (tipo is { } informado)
        {
            ConferirCombinacao(crt, informado, "regra C21a-30");
        }

        if (crt == 4)
        {
            RecusarEscopo(CamposDoSimples.Crt, MeiForaDoEvento);
        }

        if (tipo == 1)
        {
            RecusarEscopo(CamposDoSimples.TipoDeRegime,
                "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada "
                    + "pelo regime regular, não por este endpoint.");
        }

        if (crt == 3 && tipo is null)
        {
            RecusarEscopo(CamposDoSimples.Crt, RegimeNormalPuro);
        }
    }

    public void ConferirVocabulario(DocumentoDoSimples documento)
    {
        if (documento.Vocabulario == SiglaDeDocumento.Nfse)
        {
            RecusarCampoAlheio(operacao.Crt, CamposDoSimples.Crt, "NFS-e");
            RecusarCampoAlheio(operacao.TpRegime, CamposDoSimples.TipoDeRegime, "NFS-e");
            ConferirDaNfse();
        }
        else
        {
            RecusarCampoAlheio(operacao.OpSimpNac, CamposDoSimples.SituacaoDoSimples, "documento com CRT");
            RecusarCampoAlheio(operacao.RegApIbsCbs, CamposDoSimples.RegimeDoIbsCbs, "documento com CRT");
            RecusarCampoAlheio(operacao.RegApTrib, CamposDoSimples.RegimeDosTributos, "documento com CRT");
            ConferirDoCrt();
        }
    }

    public void RecusarSemParametrizacao(string data) => recusas.Recusar(
        FalhasDoSimples.SemParametrizacao,
        CamposDoSimples.Crt,
        "Não há parametrização de regime de apuração do Simples Nacional vigente para "
            + $"CRT={Texto.OuNulo(operacao.Crt)} e tpRegimeIBSCBS={Texto.OuNulo(operacao.TpRegime)} "
            + $"na data '{data}'.");

    public void RecusarForaDoEscopo(string vocabulario, RegimeInformado informado, string data)
    {
        if (vocabulario == SiglaDeDocumento.Nfse)
        {
            RecusarEscopo(CamposDoSimples.SituacaoDoSimples, informado.OpSimpNac switch
            {
                1 => "prestador não optante pelo Simples Nacional (opSimpNac=1).",
                2 => "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional.",
                var situacao => $"não há enquadramento vigente na data '{data}' para "
                    + $"opSimpNac={Texto.OuNulo(situacao)} "
                    + $"e regApIBSCBSSN={Texto.OuNulo(informado.RegApIbsCbs)}.",
            });
            return;
        }

        RecusarEscopo(CamposDoSimples.Crt, informado switch
        {
            { Crt: 4 } => MeiForaDoEvento,
            { Crt: 3, TpRegime: null } => RegimeNormalPuro,
            _ => $"não há enquadramento vigente na data '{data}' para {informado.Descrever(vocabulario)}.",
        });
    }

    private void RecusarEscopo(string campo, string motivo) =>
        recusas.Recusar(
            FalhasDoSimples.ForaDoEscopo,
            campo,
            "Operação fora do escopo do cálculo do Simples Nacional: " + motivo);

    private void RecusarCampoAlheio(string? valor, string campo, string documento)
    {
        if (Texto.Informado(valor) is { } informado)
        {
            recusas.Recusar(FalhasDoSimples.CampoDeOutroVocabulario, campo,
                $"O campo {campo} não pertence ao vocabulário de regime do {documento}, recebido: '{informado}'.");
        }
    }

    private int? LerCrt()
    {
        if (Texto.InteiroInformado(operacao.Crt) is { } crt and >= 1 and <= 4)
        {
            return crt;
        }

        recusas.Recusar(FalhasDoSimples.CrtInvalido, CamposDoSimples.Crt,
            "O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4, "
                + $"recebido: '{Texto.OuNulo(operacao.Crt)}'.");
        return null;
    }

    private bool LerTipoDeRegime(out int? tipo)
    {
        tipo = null;
        if (Texto.Informado(operacao.TpRegime) is not { } texto)
        {
            return true;
        }

        if (Texto.Inteiro(texto) is 1 or 2)
        {
            tipo = Texto.Inteiro(texto);
            return true;
        }

        recusas.Recusar(FalhasDoSimples.TipoDeRegimeInvalido, CamposDoSimples.TipoDeRegime,
            $"Tipo de regime de apuração do IBS/CBS inválido, recebido: '{texto}' (esperado 1 ou 2).");
        return false;
    }

    private void ConferirCombinacao(int crt, int tipo, string regrasDoMei)
    {
        var detalhe = (crt, tipo) switch
        {
            (4, _) => $"CRT=4 (MEI) não admite tpRegimeIBSCBS algum ({regrasDoMei} da NT 2026.005).",
            (1 or 2, 2) =>
                $"CRT={Texto.DoNumero(crt)} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).",
            (3, 1) => "CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).",
            _ => null,
        };
        if (detalhe is not null)
        {
            recusas.Recusar(FalhasDoSimples.RegimeIncompativelComCrt, CamposDoSimples.TipoDeRegime, detalhe);
        }
    }

    private void ConferirDoCrt()
    {
        if (LerCrt() is { } crt && LerTipoDeRegime(out var tipo) && tipo is { } informado)
        {
            ConferirCombinacao(crt, informado, informado == 2 ? "regras C21a-10 e C21a-30" : "regra C21a-30");
        }
    }

    private void ConferirDaNfse()
    {
        if (Texto.InteiroInformado(operacao.OpSimpNac) is not ({ } situacao and >= 1 and <= 4))
        {
            recusas.Recusar(FalhasDoSimples.SituacaoDoOptanteInvalida, CamposDoSimples.SituacaoDoSimples,
                "A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser "
                    + $"1, 2, 3 ou 4, recebido: '{Texto.OuNulo(operacao.OpSimpNac)}'.");
            return;
        }

        ConferirCampoDoOptante(
            new CampoDoOptante(
                operacao.RegApIbsCbs,
                CamposDoSimples.RegimeDoIbsCbs,
                FalhasDoSimples.RegimeDoIbsCbsInvalido,
                "regra 313 da NFS-e"),
            situacao);
        ConferirCampoDoOptante(
            new CampoDoOptante(
                operacao.RegApTrib,
                CamposDoSimples.RegimeDosTributos,
                FalhasDoSimples.RegimeDosTributosInvalido,
                "regra E0166 da NFS-e, estendida pela NT 009"),
            situacao);
    }

    private void ConferirCampoDoOptante(CampoDoOptante informacao, int situacao)
    {
        var (valor, campo, codigo, regra) = informacao;
        var optante = situacao is 3 or 4;
        var opSimpNac = Texto.DoNumero(situacao);
        if (Texto.Informado(valor) is not { } informado)
        {
            if (optante)
            {
                recusas.Recusar(codigo, campo, $"O {campo} é obrigatório com opSimpNac={opSimpNac} ({regra}).");
            }
        }
        else if (Texto.Inteiro(informado) is not (>= 1 and <= 3))
        {
            recusas.Recusar(codigo, campo, $"O {campo} deve ser 1, 2 ou 3, recebido: '{informado}'.");
        }
        else if (!optante)
        {
            var nota = campo == CamposDoSimples.RegimeDosTributos ? " (regra E0162 da NFS-e)" : "";
            recusas.Recusar(codigo, campo,
                $"O {campo} não pode ser informado com opSimpNac={opSimpNac} (não optante ou MEI){nota}.");
        }
    }
}
