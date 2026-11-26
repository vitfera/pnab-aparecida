# PNAB Aparecida

Painel de acompanhamento das inscrições nos editais da Política Nacional Aldir Blanc em Aparecida. A visão geral mostra inscrições iniciadas, enviadas, em rascunho e editais abertos. O filtro de edital ajusta os indicadores, o gráfico de envios e a tabela.

## Rodar localmente

Requer Node.js 22 ou superior.

```sh
cp -n .env.example .env.local
npm start
```

Abra [http://localhost:3100](http://localhost:3100). As variáveis do Mapas em branco ativam a demonstração.

## Conectar ao Mapas Culturais

Preencha o arquivo `.env.local` e reinicie o painel.

| Variável | Valor |
| --- | --- |
| `MAPAS_BASE_URL` | URL da instalação, incluindo o subdiretório quando houver. Exemplo `https://cultura.exemplo.gov.br/mapas`. |
| `MAPAS_PUBLIC_KEY` | Chave pública de **Meus Apps** no Mapas. |
| `MAPAS_PRIVATE_KEY` | Chave privada do mesmo App. |
| `MAPAS_OPPORTUNITY_IDS` | IDs opcionais dos editais publicados, separados por vírgula. Use quando o título não contém PNAB ou quando a instalação atende mais municípios. |
| `PORT` | Porta HTTP do painel. O padrão é `3100`. |

Use um App cuja conta tenha permissão de gestão nos editais. Com a lista de IDs em branco, o painel busca editais publicados que a conta gerencia e cujo título menciona a PNAB. O painel consulta a primeira fase de cada edital para contar cada inscrição uma vez. Os horários usam Brasília.

O servidor assina as consultas ao Mapas com as chaves do App e repassa ao navegador os totais por edital e os envios agregados por dia. Consulte a [documentação da API do Mapas Culturais](https://github.com/mapasculturais/mapasculturais/blob/develop/documentation/docs/mc_config_api.md).

```sh
npm test
```
