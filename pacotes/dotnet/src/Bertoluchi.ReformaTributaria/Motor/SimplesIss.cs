namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed class SimplesIss
{
    public List<(string Codigo, string Campo, string Detalhe)> Recusas { get; } = [];

    public List<string> Avisos { get; } = [];

    private static int? Dominio(string v, int maximo) => SimplesTexto.Inteiro(v) is { } n && n >= 1 && n <= maximo ? n : null;

    public static SimplesIss Avaliar(bool nfse, Linha atividade, SimplesItem item, Dictionary<string, int> fatos)
    {
        var trib = SimplesTexto.Informado(item.TribIssqn);
        var retencao = SimplesTexto.Informado(item.TpRetIssqn);
        var beneficio = SimplesTexto.Informado(item.TpBm);
        var iss = new SimplesIss();
        if (!nfse)
        {
            var desconsiderados = new[] { ("tribISSQN", trib), ("tpRetISSQN", retencao), ("tpBM", beneficio) }
                .Where(c => c.Item2 is not null)
                .Select(c => c.Item1)
                .ToList();
            if (desconsiderados.Count > 0)
            {
                iss.Avisos.Add($"{string.Join(", ", desconsiderados)} desconsiderado(s): os campos do ISS só valem na NFS-e.");
            }

            return iss;
        }

        var issNoSimples = atividade.B("inIssNoSimples");
        var cativ = atividade.S("cativsn");
        var tributacao = trib is null ? null : Dominio(trib, 4);
        if (trib is not null && tributacao is null)
        {
            iss.Recusas.Add(("VSN-036", "tribISSQN", $"A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '{trib}'."));
        }
        else if (trib is null && issNoSimples)
        {
            iss.Recusas.Add(("VSN-036", "tribISSQN",
                $"A tributação do ISSQN (tribISSQN) é obrigatória para a atividade {cativ}, que tem ISS no Simples Nacional."));
        }

        int? tpRet = null;
        if (retencao is not null && tributacao is { } t && t != 1)
        {
            iss.Avisos.Add($"tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN {SimplesTexto.Texto(t)} (a NFS-e recusaria a combinação: regra E0580).");
        }
        else if (retencao is not null)
        {
            tpRet = Dominio(retencao, 3);
            if (tpRet is null)
            {
                iss.Recusas.Add(("VSN-037", "tpRetISSQN", $"O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '{retencao}'."));
            }
        }
        else if (issNoSimples && tributacao == 1)
        {
            iss.Recusas.Add(("VSN-037", "tpRetISSQN",
                $"O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade {cativ}, que tem ISS no Simples Nacional."));
        }

        int? tpBm = null;
        if (beneficio is not null && !atividade.B("inAdmiteBeneficioMunicipal"))
        {
            iss.Avisos.Add($"tpBM desconsiderado: a atividade {cativ} não admite benefício municipal do ISS (regra E0536 da NFS-e: só os subitens 7.02 e 7.05, atividades 12 e 13).");
        }
        else if (beneficio is not null)
        {
            tpBm = Dominio(beneficio, 4);
            if (tpBm is null)
            {
                iss.Recusas.Add(("VSN-038", "tpBM", $"O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '{beneficio}'."));
            }
        }

        if (tpBm == 1 && tpRet is 2 or 3)
        {
            iss.Avisos.Add($"tpBM 1 (isenção) com tpRetISSQN {SimplesTexto.Texto(tpRet.Value)}: combinação recusada pela NFS-e (regra E0594); vale a isenção municipal (par sem redistribuição).");
        }

        foreach (var (campo, valor) in new[] { ("tribISSQN", tributacao), ("tpRetISSQN", tpRet), ("tpBM", tpBm) })
        {
            if (valor is { } v)
            {
                fatos[campo] = v;
            }
        }

        return iss;
    }
}
