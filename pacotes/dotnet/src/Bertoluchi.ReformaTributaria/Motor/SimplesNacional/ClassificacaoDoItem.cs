namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record ReceitaDoItem(ClassificacaoTributaria? Classificacao, TipoDeReceita? Receita)
{
    public static ReceitaDoItem Nenhuma { get; } = new(null, null);
}

internal sealed class ClassificacaoDoItem(Contexto contexto, ItemInformado item, RecusasDoItem recusas)
{
    public bool ExigeAjuste(string codigo)
    {
        var (tabelas, data) = (contexto.Tabelas, contexto.Data);
        return tabelas.Classificacoes.Por(codigo)
            .Vigentes(data)
            .Where(TributaCbs)
            .Any(classificacao => tabelas.TratamentosClassificacoes.Por(classificacao.Id)
                .Vigentes(data)
                .Any(vinculo => tabelas.Tratamentos.Por(vinculo.Tratamento)
                    .Vigentes(data)
                    .Any(tratamento => tratamento.PossuiAjuste)));
    }

    public ReceitaDoItem Classificar()
    {
        if (Texto.Aparado(item.Classificacao) is not { } codigo)
        {
            recusas.Recusar(FalhasDoSimples.ClassificacaoAusente, CamposDoSimples.Classificacao,
                "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.");
            return ReceitaDoItem.Nenhuma;
        }

        var data = contexto.Data;
        var candidatas = contexto.Tabelas.Classificacoes.Por(codigo).Where(TributaCbs).ToList();
        if (Catalogo.Recente(candidatas.Vigentes(data)) is not { } classificacao)
        {
            recusas.Recusar(FalhasDoSimples.ClassificacaoInexistente, CamposDoSimples.Classificacao,
                $"O cClassTrib '{codigo}' não existe ou não está vigente na data '{data}': "
                    + "o tpRBSN não pôde ser determinado.");
            return ReceitaDoItem.Nenhuma;
        }

        if (!candidatas.Any(AdmitidaNoDocumento))
        {
            recusas.Recusar(FalhasDoSimples.ClassificacaoNaoAdmitida, CamposDoSimples.Classificacao,
                $"O cClassTrib '{codigo}' não é admissível para o tipo de documento fiscal "
                    + $"{Texto.DoNumero(contexto.TpDoc)}.");
            return ReceitaDoItem.Nenhuma;
        }

        var tpRbsn = classificacao.TipoDeReceita;
        var receita = ReceitaVigente(tpRbsn);
        if (receita is null)
        {
            recusas.Recusar(FalhasDoSimples.SemParametrizacao, CamposDoSimples.Classificacao,
                $"Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN={tpRbsn} "
                    + $"na data '{data}'.");
        }

        return new ReceitaDoItem(classificacao, receita);
    }

    private bool TributaCbs(ClassificacaoTributaria classificacao) =>
        contexto.Tabelas.SituacoesDoTributo(Tributo.Cbs).Any(vinculo => vinculo.Situacao == classificacao.Situacao);

    private bool AdmitidaNoDocumento(ClassificacaoTributaria classificacao)
    {
        var tipos = contexto.CadastrosDoDocumento();
        return contexto.Tabelas.TiposDfeClassificacoes.Por(classificacao.Id)
            .Vigentes(contexto.Data)
            .Any(vinculo => tipos.Any(tipo => tipo.Id == vinculo.TipoDeDocumentoId));
    }

    private TipoDeReceita? ReceitaVigente(string codigo) =>
        contexto.Catalogo.Tabelas.TiposDeReceita.Vigentes(contexto.Data)
            .Where(tipo => tipo.Codigo == codigo
                && (tipo.Vocabulario is null || tipo.Vocabulario == contexto.Vocabulario))
            .OrderByDescending(tipo => tipo.Vocabulario is not null)
            .ThenByDescending(tipo => tipo.Periodo.Inicio, StringComparer.Ordinal)
            .FirstOrDefault();
}
