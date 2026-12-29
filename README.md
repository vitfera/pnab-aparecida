# PNAB Aparecida

Painel de acompanhamento das inscrições nos editais da Política Nacional Aldir Blanc em Aparecida. A visão geral mostra inscrições iniciadas, enviadas, em rascunho e editais abertos. O filtro de edital ajusta os indicadores, o gráfico de rascunhos e envios e a tabela.

## Rodar com Docker

```sh
cp -n .env.example .env.local
docker compose up --build -d
```

Abra [http://localhost:3021](http://localhost:3021). O Compose usa a porta `3021` no host e no contêiner, tanto localmente como em produção. As variáveis do Mapas em branco ativam a demonstração.

Para executar diretamente com Node.js 22 ou superior, use `npm start`.

## Publicar no cPanel

O cPanel atualiza o clone pelo Git Version Control. O Passenger executa o Node.js, que serve o painel e consulta a API do Mapas. A tarefa em `.cpanel.yml` valida a sintaxe e solicita o reinício da aplicação.

1. Em **Git Version Control**, clone a branch `main` em `repositories/pnab-aparecida`, dentro da conta e fora de todas as raízes públicas. Reserve um subdomínio HTTPS para o painel e mantenha a raiz desse domínio em uma pasta separada do clone.
2. No clone privado, crie o arquivo de configuração e restrinja suas permissões.

   ```sh
   umask 077
   cp -n .env.example .env.local
   chmod 600 .env.local
   ```

   Preencha ali `MAPAS_BASE_URL` com a URL HTTPS do Mapas, as duas chaves do App e, se for o caso, `MAPAS_OPPORTUNITY_IDS`. A aplicação também aceita variáveis de ambiente do processo.
3. Em **Setup Node.js App**, configure o Node.js 24 (22 ou superior), modo **Production**, Application root `repositories/pnab-aparecida`, Application URL na raiz do subdomínio e Application startup file `app.cjs`. O Passenger recebe as conexões pelo Apache e encaminha as requisições para o Node. [Node.js Selector do CloudLinux](https://docs.cloudlinux.com/cloudlinuxos/lve_manager/#nodejs-selector-client-plugin)
4. Em **Git Version Control → Manage → Pull or Deploy**, use **Update from Remote** e **Deploy HEAD Commit**. Confira o painel em HTTPS e confirme que `/api/dashboard` retorna `mode: "live"`. [Fluxo de deploy por Git do cPanel](https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-deployment/)

A chave privada fica no processo Node. O navegador recebe o painel e os indicadores agregados. O arquivo `.env.local` fica fora da raiz pública, do Git e do contexto do Docker. O servidor do painel devolve HTTP 404 para pedidos de `/.env.local`, `/.git/config` e `/server/mapas.js`.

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
