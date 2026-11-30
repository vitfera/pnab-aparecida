# PNAB Aparecida

Painel de acompanhamento das inscrições nos editais da Política Nacional Aldir Blanc em Aparecida. A visão geral mostra inscrições iniciadas, enviadas, em rascunho e editais abertos. O filtro de edital ajusta os indicadores, o gráfico de rascunhos e envios e a tabela.

## Rodar com Docker

```sh
cp -n .env.example .env.local
docker compose up --build -d
```

Abra [http://localhost:3021](http://localhost:3021). O Compose usa a porta `3021` no host e no contêiner, tanto localmente como em produção. As variáveis do Mapas em branco ativam a demonstração.

Para executar diretamente com Node.js 22 ou superior, use `npm start`.

## Conectar ao Mapas Culturais

Preencha o arquivo `.env.local` e recrie o contêiner com `docker compose up -d --force-recreate`. Se o Mapas estiver rodando no MAMP da sua máquina, use `host.docker.internal` no lugar de `localhost` na URL, mantendo a porta e o subdiretório do MAMP.

| Variável | Valor |
| --- | --- |
| `MAPAS_BASE_URL` | URL da instalação, incluindo o subdiretório quando houver. Exemplo `https://cultura.exemplo.gov.br/mapas`. |
| `MAPAS_PUBLIC_KEY` | Chave pública de **Meus Apps** no Mapas. |
| `MAPAS_PRIVATE_KEY` | Chave privada do mesmo App. |
| `MAPAS_OPPORTUNITY_IDS` | IDs opcionais dos editais publicados, separados por vírgula. Use quando o título não contém PNAB ou quando a instalação atende mais municípios. |

Use um App cuja conta tenha permissão de gestão nos editais. Com a lista de IDs em branco, o painel busca editais publicados que a conta gerencia e cujo título menciona a PNAB. O painel consulta a primeira fase de cada edital para contar cada inscrição uma vez. Os horários usam Brasília.

O servidor assina as consultas ao Mapas com as chaves do App e repassa ao navegador os totais por edital e os envios agregados por dia. Consulte a [documentação da API do Mapas Culturais](https://github.com/mapasculturais/mapasculturais/blob/develop/documentation/docs/mc_config_api.md).

## Compatibilidade com MultipleLocalAuth

Se o Mapas devolver um erro sobre `userMustChangePassword()` em consultas com JWT, a instalação precisa da [correção de compatibilidade do MultipleLocalAuth](https://github.com/mapasculturais/plugin-MultipleLocalAuth/commit/9b305a86a1e7bbd0f2029eb2f2f0266fbbb24767). Depois de atualizar o plugin no Portal, use **Atualizar** no painel para testar a consulta novamente.

## Testes

```sh
npm test
```
