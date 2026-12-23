using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record AliquotasResolvidas(ParDeAliquotas Aliquotas, ResolucaoDoItem? Resolucao)
{
    public static AliquotasResolvidas Nenhuma { get; } = new(ParDeAliquotas.Nenhuma, null);
}

internal sealed record AliquotasExigidas(bool Cbs, bool Ibs);

internal sealed class AliquotasDoItem(
    Contexto contexto, ItemInformado item, LeituraDoItem leitura, RecusasDoItem recusas)
{
    private static readonly CampoObrigatorio Cbs = new(
        CamposDoSimples.AliquotaDaCbs, FalhasDoSimples.CbsAusente, FalhasDoSimples.CbsInvalida);

    private static readonly CampoObrigatorio Ibs = new(
        CamposDoSimples.AliquotaDoIbs, FalhasDoSimples.IbsAusente, FalhasDoSimples.IbsInvalido);

    public AliquotasResolvidas Resolver(AtividadeDeclarada atividade, TipoDeReceita? receita)
    {
        if (!contexto.Regime.CalculaTributos)
        {
            return AliquotasResolvidas.Nenhuma;
        }

        var cbs = atividade is { Cadastro: not null, Admissivel: true } && receita?.ExigeAliquota == true;
        var exigidas = new AliquotasExigidas(cbs, cbs && contexto.Regime.GeraIbs);
        if (contexto.Informadas)
        {
            return LerInformadas(exigidas);
        }

        return contexto.Linha is { } linha
            ? ResolverPelaLinha(atividade, exigidas, linha)
            : AliquotasResolvidas.Nenhuma;
    }

    public ResolucaoDoItem SemAliquota(string? atividade, string motivo) =>
        new() { Numero = item.Numero, CAtivSN = atividade, Motivo = motivo };

    private AliquotasResolvidas LerInformadas(AliquotasExigidas exigidas)
    {
        var cbs = LerAliquota(item.AliquotaCbs, exigidas.Cbs, Cbs);
        var ibs = LerAliquota(item.AliquotaIbs, exigidas.Ibs, Ibs);
        return new AliquotasResolvidas(new ParDeAliquotas(cbs, ibs), null);
    }

    private DecimalExato? LerAliquota(string? texto, bool exigida, CampoObrigatorio campo)
    {
        if (Texto.Informado(texto) is { } informado)
        {
            return leitura.LerDecimal(informado, FormatoNumerico.Aliquota, campo);
        }

        if (exigida)
        {
            recusas.Recusar(
                campo.Ausente, campo.Campo, "A alíquota é exigida para o cálculo do item e não foi informada.");
        }

        return null;
    }

    private AliquotasResolvidas ResolverPelaLinha(
        AtividadeDeclarada atividade, AliquotasExigidas exigidas, LinhaDeAliquotas linha)
    {
        if (atividade.Cadastro is not { } cadastro)
        {
            var desconhecida = SemAliquota(atividade.Codigo, "ATIVIDADE_DESCONHECIDA");
            return new AliquotasResolvidas(ParDeAliquotas.Nenhuma, desconhecida);
        }

        var fatos = new Dictionary<string, int>(contexto.Fatos, StringComparer.Ordinal);
        var avisos = atividade.Admissivel ? AvaliarIss(cadastro, fatos) : [];
        var seletor = new SeletorDeAliquota(contexto, linha);
        var escolha = seletor.Escolher(cadastro, atividade.Admissivel, fatos);
        if (escolha.Motivo == EscolhaDeAliquota.FatorRAusente)
        {
            var ponteiro = $"#/{CamposDoSimples.AliquotasEfetivas}/{CamposDoSimples.FatorR}";
            recusas.RecusarNoPonteiro(FalhasDoSimples.FatorRAusente, ponteiro,
                $"O fatorR é exigido: a atividade {Texto.OuNulo(atividade.Codigo)} é sujeita ao fator "
                    + "\"r\" (Anexo III ou V).");
        }

        if (escolha.SemAusente)
        {
            avisos.Add($"Par sem redistribuição do ISS ausente no anexo {Texto.OuNulo(escolha.Anexo)}; "
                + "aplicado o par com redistribuição, igual quando o ISS não passa do teto.");
        }

        ExigirDoAnexo(escolha, exigidas);
        var resolucao = new ResolucaoDoItem
        {
            Numero = item.Numero,
            CAtivSN = atividade.Codigo,
            AnexoAplicado = escolha.Anexo,
            TipoAliquota = escolha.Tipo,
            RegraAliquota = escolha.Regra,
            PIBSSN = escolha.Par?.Ibs,
            PCBSSN = escolha.Par?.Cbs,
            Motivo = escolha.Motivo,
            Avisos = avisos,
        };
        return new AliquotasResolvidas(escolha.Par ?? ParDeAliquotas.Nenhuma, resolucao);
    }

    private List<string> AvaliarIss(AtividadeDoSimples atividade, Dictionary<string, int> fatos)
    {
        var nfse = contexto.Vocabulario == SiglaDeDocumento.Nfse;
        var iss = AvaliacaoDoIss.Avaliar(nfse, atividade, item, fatos);
        foreach (var (codigo, campo, detalhe) in iss.Recusas)
        {
            recusas.Recusar(codigo, campo, detalhe);
        }

        return iss.Avisos;
    }

    private void ExigirDoAnexo(EscolhaDeAliquota escolha, AliquotasExigidas exigidas)
    {
        if (escolha.Caminho is null)
        {
            return;
        }

        if (exigidas.Cbs && escolha.Par?.Cbs is null)
        {
            RecusarAusenteNoAnexo(escolha, Cbs);
        }

        if (exigidas.Ibs && escolha.Par?.Ibs is null)
        {
            RecusarAusenteNoAnexo(escolha, Ibs);
        }
    }

    private void RecusarAusenteNoAnexo(EscolhaDeAliquota escolha, CampoObrigatorio campo)
    {
        var anexo = Texto.OuNulo(escolha.Anexo);
        var semRedistribuicao = escolha.Tipo == EscolhaDeAliquota.SemRedistribuicao && !escolha.SemAusente;
        var detalhe = escolha.Tipo == EscolhaDeAliquota.ParUnico
            ? $"A alíquota {campo.Campo} do anexo {anexo} é exigida para o cálculo do item "
                + "e não está na linha de alíquotas."
            : $"A alíquota {campo.Campo} do anexo {anexo} (par {(semRedistribuicao ? "sem" : "com")} "
                + $"redistribuição do ISS, regra {Texto.OuNulo(escolha.Regra)}) é exigida "
                + "para o cálculo do item e não está na linha de alíquotas.";
        var ponteiro = $"#/{CamposDoSimples.AliquotasEfetivas}/{escolha.Caminho}/{campo.Campo}";
        recusas.RecusarNoPonteiro(campo.Ausente, ponteiro, detalhe);
    }
}
