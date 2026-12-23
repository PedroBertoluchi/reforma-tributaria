namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record DocumentoInformado(int TpDoc, DocumentoDoSimples Cadastro);

internal sealed class ConferenciaDaOperacao(
    BaseDeDados tabelas, Catalogo catalogo, OperacaoInformada operacao, RecusasDaOperacao recusas)
{
    public void ConferirIdentificacao()
    {
        if (string.IsNullOrWhiteSpace(operacao.Id))
        {
            recusas.Recusar(
                FalhasDoSimples.IdentificacaoAusente,
                CamposDoSimples.Id,
                "O identificador da operação (id) é obrigatório.");
        }

        if (string.IsNullOrWhiteSpace(operacao.Versao))
        {
            recusas.Recusar(
                FalhasDoSimples.IdentificacaoAusente,
                CamposDoSimples.Versao,
                "A versão do payload (versao) é obrigatória.");
        }
    }

    public string? LerData()
    {
        if (Texto.Aparado(operacao.Data) is not { } data)
        {
            recusas.Recusar(
                FalhasDoSimples.DataInvalida, CamposDoSimples.Data, "A data do fato gerador é obrigatória.");
            return null;
        }

        if (DataIso.Valida(data))
        {
            return data;
        }

        recusas.Recusar(FalhasDoSimples.DataInvalida, CamposDoSimples.Data,
            $"Data inválida, recebido: '{Texto.OuNulo(operacao.Data)}' (esperado YYYY-MM-DD).");
        return null;
    }

    public void ConferirEnte()
    {
        if (Texto.Informado(operacao.TpEnteGov) is { } informado && Texto.Inteiro(informado) is not (>= 1 and <= 4))
        {
            recusas.Recusar(FalhasDoSimples.EnteGovernamentalInvalido, CamposDoSimples.EnteGovernamental,
                $"Tipo de ente governamental inválido, recebido: '{informado}' (esperado 1, 2, 3 ou 4).");
        }
    }

    public void ConferirItens()
    {
        if (operacao.Itens is not { Count: > 0 })
        {
            recusas.Recusar(
                FalhasDoSimples.ItensAusentes,
                CamposDoSimples.Itens,
                "A lista de itens é obrigatória e não pode estar vazia.");
        }
    }

    public DocumentoInformado? LerDocumento(string? data)
    {
        if (Texto.Informado(operacao.TpDoc) is not { } texto)
        {
            recusas.Recusar(
                FalhasDoSimples.TipoDeDocumentoAusente,
                CamposDoSimples.TipoDeDocumento,
                "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
            return null;
        }

        if (Texto.Inteiro(texto) is not { } tpDoc)
        {
            RecusarDocumentoNaoSuportado();
            return null;
        }

        if (data is null)
        {
            return null;
        }

        var tipos = tabelas.TiposDfe.Por(Texto.DoNumero(tpDoc)).Vigentes(data).ToList();
        if (tipos.Any(tipo => !tipo.PossuiTratamento))
        {
            recusas.Recusar(FalhasDoSimples.DocumentoNaoSuportado, CamposDoSimples.TipoDeDocumento,
                $"Tipo de documento fiscal (tpDoc) de código {Texto.DoNumero(tpDoc)} "
                    + "ainda não possui tratamento implementado no cálculo do Simples Nacional.");
            return null;
        }

        var cadastro = Catalogo.Recente(catalogo.Tabelas.Documentos.Vigentes(data)
            .Where(candidato => tipos.Any(tipo => tipo.Id == candidato.TipoDeDocumentoId)));
        if (cadastro is null)
        {
            RecusarDocumentoNaoSuportado();
            return null;
        }

        return new DocumentoInformado(tpDoc, cadastro);
    }

    public void ConferirQuantidadeDeItens(DocumentoDoSimples documento)
    {
        var quantidade = operacao.Itens?.Count ?? 0;
        if (documento.MaximoDeItens is { } maximo && maximo >= 0 && quantidade > maximo)
        {
            var admite = maximo == 1 ? "exatamente 1 item" : $"no máximo {Texto.DoNumero(maximo)} itens";
            var tpDoc = Texto.Aparar(Texto.OuNulo(operacao.TpDoc));
            var recebidos = Texto.DoNumero(quantidade);
            recusas.Recusar(
                FalhasDoSimples.QuantidadeDeItensInvalida,
                CamposDoSimples.Itens,
                $"O documento {tpDoc} admite {admite}, recebidos {recebidos}.");
        }
    }

    private void RecusarDocumentoNaoSuportado() => recusas.Recusar(
        FalhasDoSimples.DocumentoNaoSuportado,
        CamposDoSimples.TipoDeDocumento,
        "Tipo de documento não suportado pelo cálculo do Simples Nacional, "
            + $"recebido: '{Texto.OuNulo(operacao.TpDoc)}'.");
}
