namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record AtividadeDeclarada(string? Codigo, AtividadeDoSimples? Cadastro, bool Admissivel)
{
    public static AtividadeDeclarada Nenhuma { get; } = new(null, null, false);
}

internal sealed class AtividadeDoItem(Contexto contexto, ItemInformado item, RecusasDoItem recusas)
{
    public string? LerCodigo()
    {
        if (Texto.Aparado(item.Atividade) is not { } codigo)
        {
            return null;
        }

        var umDigito = codigo.Length == 1 && codigo[0] is >= '0' and <= '9';
        return contexto.Vocabulario is not null && umDigito ? "0" + codigo : codigo;
    }

    public AtividadeDeclarada Declarar(TipoDeReceita? receita)
    {
        if (LerCodigo() is not { } codigo)
        {
            return AtividadeDeclarada.Nenhuma;
        }

        var cadastro = Catalogo.Recente(contexto.Catalogo.Tabelas.Atividades.Vigentes(contexto.Data)
            .Where(candidata => candidata.Codigo == codigo));
        var admissivel = cadastro is not null && AdmitidaNoDocumento(cadastro);
        if (admissivel && cadastro is { NaoTributavel: true } && receita is { VedadoNaoTributavel: true } vedada)
        {
            recusas.Recusar(FalhasDoSimples.AtividadeIncompativel, CamposDoSimples.Atividade,
                $"O código de atividade '{codigo}' (Operações não Tributáveis) é incompatível com cClassTrib "
                    + $"de tpRBSN={vedada.Codigo}.");
        }

        return new AtividadeDeclarada(codigo, cadastro, admissivel);
    }

    public MotivoDoEstado? MotivoDeNaoCalcular(AtividadeDeclarada atividade)
    {
        var catalogo = contexto.Catalogo;
        if (atividade.Codigo is not { } codigo)
        {
            return catalogo.Motivo("CATIVSN_AUSENTE");
        }

        if (atividade.Cadastro is null)
        {
            return catalogo.Motivo("CATIVSN_DESCONHECIDO", codigo);
        }

        var documento = contexto.Sigla.Length > 0 ? contexto.Sigla : "informado";
        return atividade.Admissivel
            ? null
            : catalogo.Motivo(
                "CATIVSN_INADMISSIVEL_NO_DOCUMENTO", codigo, documento, Texto.DoNumero(contexto.TpDoc));
    }

    private bool AdmitidaNoDocumento(AtividadeDoSimples atividade)
    {
        var tipos = contexto.CadastrosDoDocumento();
        return contexto.Catalogo.Tabelas.AtividadesDosDocumentos.Vigentes(contexto.Data)
            .Any(vinculo => vinculo.AtividadeId == atividade.Id
                && tipos.Any(tipo => tipo.Id == vinculo.TipoDeDocumentoId));
    }
}
