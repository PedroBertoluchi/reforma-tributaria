namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record RecusaDeCampo(string Codigo, string Campo, string Detalhe);

internal sealed class AvaliacaoDoIss
{
    private readonly AtividadeDoSimples _atividade;

    private AvaliacaoDoIss(AtividadeDoSimples atividade) => _atividade = atividade;

    public List<RecusaDeCampo> Recusas { get; } = [];

    public List<string> Avisos { get; } = [];

    public static AvaliacaoDoIss Avaliar(
        bool nfse, AtividadeDoSimples atividade, ItemInformado item, Dictionary<string, int> fatos)
    {
        var iss = new AvaliacaoDoIss(atividade);
        if (!nfse)
        {
            iss.Desconsiderar(item);
            return iss;
        }

        var tributacao = iss.LerTributacao(Texto.Informado(item.TribIssqn));
        var retencao = iss.LerRetencao(Texto.Informado(item.TpRetIssqn), tributacao);
        var beneficio = iss.LerBeneficio(Texto.Informado(item.TpBm));
        iss.AvisarIsencaoComRetencao(beneficio, retencao);
        fatos.Anotar(CamposDoSimples.TributacaoDoIss, tributacao);
        fatos.Anotar(CamposDoSimples.RetencaoDoIss, retencao);
        fatos.Anotar(CamposDoSimples.BeneficioDoIss, beneficio);
        return iss;
    }

    private static int? Dominio(string texto, int maximo) =>
        Texto.Inteiro(texto) is { } numero && numero >= 1 && numero <= maximo ? numero : null;

    private void Desconsiderar(ItemInformado item)
    {
        string?[] campos =
        [
            Texto.Informado(item.TribIssqn) is null ? null : CamposDoSimples.TributacaoDoIss,
            Texto.Informado(item.TpRetIssqn) is null ? null : CamposDoSimples.RetencaoDoIss,
            Texto.Informado(item.TpBm) is null ? null : CamposDoSimples.BeneficioDoIss,
        ];
        var informados = string.Join(", ", campos.OfType<string>());
        if (informados.Length > 0)
        {
            Avisos.Add($"{informados} desconsiderado(s): os campos do ISS só valem na NFS-e.");
        }
    }

    private void Recusar(string codigo, string campo, string detalhe) =>
        Recusas.Add(new RecusaDeCampo(codigo, campo, detalhe));

    private int? LerTributacao(string? declarada)
    {
        if (declarada is null)
        {
            if (_atividade.IssNoSimples)
            {
                Recusar(FalhasDoSimples.TributacaoDoIss, CamposDoSimples.TributacaoDoIss,
                    $"A tributação do ISSQN (tribISSQN) é obrigatória para a atividade {_atividade.Codigo}, "
                        + "que tem ISS no Simples Nacional.");
            }

            return null;
        }

        var tributacao = Dominio(declarada, 4);
        if (tributacao is null)
        {
            Recusar(FalhasDoSimples.TributacaoDoIss, CamposDoSimples.TributacaoDoIss,
                $"A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '{declarada}'.");
        }

        return tributacao;
    }

    private int? LerRetencao(string? declarada, int? tributacao)
    {
        if (declarada is null)
        {
            if (_atividade.IssNoSimples && tributacao == 1)
            {
                Recusar(FalhasDoSimples.RetencaoDoIss, CamposDoSimples.RetencaoDoIss,
                    "O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade "
                        + $"{_atividade.Codigo}, que tem ISS no Simples Nacional.");
            }

            return null;
        }

        if (tributacao is { } codigo && codigo != 1)
        {
            Avisos.Add("tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN "
                + $"{Texto.DoNumero(codigo)} (a NFS-e recusaria a combinação: regra E0580).");
            return null;
        }

        var retencao = Dominio(declarada, 3);
        if (retencao is null)
        {
            Recusar(FalhasDoSimples.RetencaoDoIss, CamposDoSimples.RetencaoDoIss,
                $"O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '{declarada}'.");
        }

        return retencao;
    }

    private int? LerBeneficio(string? declarado)
    {
        if (declarado is null)
        {
            return null;
        }

        if (!_atividade.AdmiteBeneficioMunicipal)
        {
            Avisos.Add($"tpBM desconsiderado: a atividade {_atividade.Codigo} não admite benefício municipal do ISS "
                + "(regra E0536 da NFS-e: só os subitens 7.02 e 7.05, atividades 12 e 13).");
            return null;
        }

        var beneficio = Dominio(declarado, 4);
        if (beneficio is null)
        {
            Recusar(FalhasDoSimples.BeneficioDoIss, CamposDoSimples.BeneficioDoIss,
                $"O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '{declarado}'.");
        }

        return beneficio;
    }

    private void AvisarIsencaoComRetencao(int? beneficio, int? retencao)
    {
        if (beneficio == 1 && retencao is 2 or 3)
        {
            Avisos.Add($"tpBM 1 (isenção) com tpRetISSQN {Texto.DoNumero(retencao.Value)}: combinação recusada "
                + "pela NFS-e (regra E0594); vale a isenção municipal (par sem redistribuição).");
        }
    }
}
