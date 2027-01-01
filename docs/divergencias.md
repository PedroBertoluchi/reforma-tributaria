# Diferenças conhecidas em relação ao motor oficial

| Onde | Motor oficial | Aqui | Motivo |
|---|---|---|---|
| `aliquotasNominais.impostoSeletivo` em fato gerador de 2027 | recusa com 422 (informada indevidamente); sem ela, calcula a venda sem o Imposto Seletivo quando a base não traz a alíquota (medido no motor 1.8.0) | aceita a alíquota do Seletivo informada e calcula; sem ela, responde como o oficial. `cbs`, `ibsEstadual` e `ibsMunicipal` continuam recusadas até 2027 | a Lei nº 15.588, de 2026, já fixou alíquotas de 2027 que a base oficial ainda não traz |
| Erro "Campos inválidos." com mais de um campo | lista os campos na ordem de um conjunto Java, sem ordem garantida | lista em ordem alfabética do caminho do campo | mesma entrada precisa dar sempre a mesma saída |
| Operação com vários itens em que mais de um tem erro | processa os itens em paralelo e acusa um deles ao acaso: o mesmo pedido pode ter respostas diferentes | acusa sempre o primeiro item com erro, na ordem enviada | mesma entrada precisa dar sempre a mesma saída |
| JSON que o serviço não consegue ler (status 400) | devolve o texto da biblioteca Java de leitura (Jackson) | mesmo status, com texto que pode ser diferente | o texto descreve classes internas do Java |
| Alguns erros internos (status 500) | o detalhe traz o nome do método Java que falhou e, depois de muitas repetições, a máquina Java deixa de enviar o detalhe | mesmo status, sem o detalhe | o próprio oficial não devolve sempre o mesmo texto |
| Número gigante (como 1e999999999) | em campo desconhecido, ignora e calcula; em campo conhecido da observabilidade, aceitou até 1e1101 e marcou o item com `VAL-010` | recusa com 400, em campo que o motor lê, o número com mais de 200 caracteres ou que passe de 200 casas ou zeros, nas três linguagens; no Simples Nacional, a base e os percentuais seguem a regra de formato do campo (como `VSN-005`); acima de 1.000 caracteres ou casas, o pacote TypeScript recusa com 400 em qualquer campo, mesmo de texto ou desconhecido | limite de segurança |
| Data e hora no ano 0000 | lê a data e segue a validação (404 na tabela que não tem linha para ela) | o .NET recusa com 400 no regime geral, na observabilidade e no pedágio, e no Simples Nacional acusa a data como inválida (`VSN-012`); TypeScript e Rust leem a data | o tipo de data do .NET começa no ano 1 |
| Texto com metade de um par substituto (como `"\ud800"`) | aceita: 404 no `ncm` do regime geral e 200 na observabilidade | o .NET recusa com 400; TypeScript e Rust respondem como o oficial | limite do leitor de JSON do .NET |
| Grupo repetido no mesmo objeto, inválido na primeira vez | recusa com 400 (medido em `gCompraGov`) | o TypeScript responde como o oficial; o .NET e o Rust calculam pela última ocorrência, também em `aliquotasEfetivas` do Simples Nacional | o .NET e o Rust leem só a última ocorrência |
| Campo desconhecido com muitos níveis, um dentro do outro | aceitou 70 níveis no teste | recusa com 400 acima de 64 níveis (TypeScript e Rust) ou 32 (.NET) | limite de segurança |
| Nome de campo com 60000 letras | recusa com 400 | aceita e ignora o campo | o limite de nome é da biblioteca Java |
| Corpo muito grande | aceitou 600 mil letras no teste | recusa com 400 acima de 4 MiB em UTF-8, nas três linguagens | limite nosso |
| Listas muito longas (itens, inclusive no Simples Nacional, documentos de ajuste e trechos de pedágio) | não medido | recusa com 400 acima de 2.000, contando a soma das chaves repetidas, nas três linguagens | limite nosso |

A conferência automática compara os campos dessa mensagem sem considerar a ordem. Todo o resto é comparado por igualdade.
