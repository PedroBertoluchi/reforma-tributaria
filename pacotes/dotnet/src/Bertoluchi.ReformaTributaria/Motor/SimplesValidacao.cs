namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class SimplesPreparacao
{
    private void Incluir(string codigo, string campo, string detalhe) => Erros.Add((System.Text.Json.Nodes.JsonNode)catalogo.Erro(codigo, "#/" + campo, detalhe));

    private void Identificacao()
    {
        if (SimplesTexto.Branco(o.Id))
        {
            Incluir("VSN-013", "id", "O identificador da operação (id) é obrigatório.");
        }

        if (SimplesTexto.Branco(o.Versao))
        {
            Incluir("VSN-013", "versao", "A versão do payload (versao) é obrigatória.");
        }
    }

    private string? DataDaOperacao()
    {
        if (SimplesTexto.Informado(o.Data) is not { } texto)
        {
            Incluir("VSN-012", "data", "A data do fato gerador é obrigatória.");
            return null;
        }

        var aparada = SimplesTexto.Aparar(texto);
        if (ConsultaData.Valida(aparada))
        {
            return aparada;
        }

        Incluir("VSN-012", "data", $"Data inválida, recebido: '{SimplesTexto.Cru(o.Data)}' (esperado YYYY-MM-DD).");
        return null;
    }

    private void Ente()
    {
        if (SimplesTexto.Informado(o.TpEnteGov) is { } t && SimplesTexto.Inteiro(t) is not (>= 1 and <= 4))
        {
            Incluir("VSN-024", "tpEnteGov", $"Tipo de ente governamental inválido, recebido: '{t}' (esperado 1, 2, 3 ou 4).");
        }
    }

    private void Itens()
    {
        if (o.Itens is not { Count: > 0 })
        {
            Incluir("VSN-011", "itens", "A lista de itens é obrigatória e não pode estar vazia.");
        }
    }

    private void NaoSuportado() => Incluir("VSN-015", "tpDoc",
        $"Tipo de documento não suportado pelo cálculo do Simples Nacional, recebido: '{SimplesTexto.Cru(o.TpDoc)}'.");

    private (int TpDoc, Linha Linha)? Documento(string? data)
    {
        if (SimplesTexto.Informado(o.TpDoc) is not { } texto)
        {
            Incluir("VSN-014", "tpDoc", "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
            return null;
        }

        if (SimplesTexto.Inteiro(texto) is not { } tpDoc)
        {
            NaoSuportado();
            return null;
        }

        if (data is null)
        {
            return null;
        }

        var tipos = nucleo.Por("tiposDfe", SimplesTexto.Texto(tpDoc));
        if (tipos.Any(t => !t.B("possuiTratamento") && t.Vigente(data)))
        {
            Incluir("VSN-015", "tpDoc",
                $"Tipo de documento fiscal (tpDoc) de código {SimplesTexto.Texto(tpDoc)} ainda não possui tratamento implementado no cálculo do Simples Nacional.");
            return null;
        }

        var documento = SimplesCatalogo.Recente(catalogo.Dados.Todas("tiposDfeCalculo")
            .Where(d => d.Vigente(data) && tipos.Any(t => t.S("id") == d.S("tpdfId") && t.Vigente(data))));
        if (documento is null)
        {
            NaoSuportado();
            return null;
        }

        return (tpDoc, documento);
    }

    private int? Crt()
    {
        if (SimplesTexto.Numero(o.Crt) is { } crt and >= 1 and <= 4)
        {
            return crt;
        }

        Incluir("VSN-016", "CRT",
            $"O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4, recebido: '{SimplesTexto.Cru(o.Crt)}'.");
        return null;
    }

    private bool TipoDeRegime(out int? tipo)
    {
        tipo = null;
        if (SimplesTexto.Informado(o.TpRegime) is not { } texto)
        {
            return true;
        }

        if (SimplesTexto.Inteiro(texto) is 1 or 2)
        {
            tipo = SimplesTexto.Inteiro(texto);
            return true;
        }

        Incluir("VSN-017", "tpRegimeIBSCBS", $"Tipo de regime de apuração do IBS/CBS inválido, recebido: '{texto}' (esperado 1 ou 2).");
        return false;
    }

    private void Incompativel(string detalhe) => Incluir("VSN-018", "tpRegimeIBSCBS", detalhe);

    private void Escopo(string campo, string motivo) =>
        Incluir("VSN-019", campo, "Operação fora do escopo do cálculo do Simples Nacional: " + motivo);

    private void RegimeAssistido()
    {
        if (Crt() is not { } crt || !TipoDeRegime(out var tipo))
        {
            return;
        }

        switch (crt, tipo)
        {
            case (4, not null):
                Incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005).");
                break;
            case (1 or 2, 2):
                Incompativel($"CRT={SimplesTexto.Texto(crt)} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).");
                break;
            case (3, 1):
                Incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).");
                break;
        }

        if (crt == 4)
        {
            Escopo("CRT", "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.");
        }

        if (tipo == 1)
        {
            Escopo("tpRegimeIBSCBS", "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada pelo regime regular, não por este endpoint.");
        }

        if (crt == 3 && tipo is null)
        {
            Escopo("CRT", "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.");
        }
    }

    private void RegimeCrt()
    {
        if (Crt() is not { } crt || !TipoDeRegime(out var tipo) || tipo is null)
        {
            return;
        }

        switch (crt, tipo)
        {
            case (4, 2):
                Incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regras C21a-10 e C21a-30 da NT 2026.005).");
                break;
            case (4, _):
                Incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005).");
                break;
            case (1 or 2, 2):
                Incompativel($"CRT={SimplesTexto.Texto(crt)} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).");
                break;
            case (3, 1):
                Incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).");
                break;
        }
    }

    private void Proibido(string? valor, string campo, string documento)
    {
        if (SimplesTexto.Informado(valor) is { } v)
        {
            Incluir("VSN-033", campo, $"O campo {campo} não pertence ao vocabulário de regime do {documento}, recebido: '{v}'.");
        }
    }

    private void RegimeNfse()
    {
        if (SimplesTexto.Numero(o.OpSimpNac) is not ({ } op and >= 1 and <= 4))
        {
            Incluir("VSN-030", "opSimpNac",
                $"A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser 1, 2, 3 ou 4, recebido: '{SimplesTexto.Cru(o.OpSimpNac)}'.");
            return;
        }

        var optante = op is 3 or 4;
        var operacao = SimplesTexto.Texto(op);
        foreach (var (valor, campo, codigo, regra) in new[]
        {
            (o.RegApIbsCbs, "regApIBSCBSSN", "VSN-031", "regra 313 da NFS-e"),
            (o.RegApTrib, "regApTribSN", "VSN-032", "regra E0166 da NFS-e, estendida pela NT 009"),
        })
        {
            if (SimplesTexto.Informado(valor) is { } v)
            {
                if (SimplesTexto.Inteiro(v) is not (>= 1 and <= 3))
                {
                    Incluir(codigo, campo, $"O {campo} deve ser 1, 2 ou 3, recebido: '{v}'.");
                }
                else if (!optante)
                {
                    var nota = campo == "regApTribSN" ? " (regra E0162 da NFS-e)" : "";
                    Incluir(codigo, campo, $"O {campo} não pode ser informado com opSimpNac={operacao} (não optante ou MEI){nota}.");
                }
            }
            else if (optante)
            {
                Incluir(codigo, campo, $"O {campo} é obrigatório com opSimpNac={operacao} ({regra}).");
            }
        }
    }

    private void ForaDoEscopo(string vocabulario, SimplesRegime i, string data)
    {
        if (vocabulario == "NFSE")
        {
            Escopo("opSimpNac", i.OpSimpNac switch
            {
                1 => "prestador não optante pelo Simples Nacional (opSimpNac=1).",
                2 => "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional.",
                var op => $"não há enquadramento vigente na data '{data}' para opSimpNac={SimplesTexto.OuNulo(op)} e regApIBSCBSSN={SimplesTexto.OuNulo(i.RegApIbsCbs)}.",
            });
            return;
        }

        Escopo("CRT", i switch
        {
            { Crt: 4 } => "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.",
            { Crt: 3, TpRegime: null } => "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.",
            _ => $"não há enquadramento vigente na data '{data}' para {i.Descrever(vocabulario)}.",
        });
    }
}
