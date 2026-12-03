# Interfaces para agentes
## Implementação
1. public/robots.txt: Content-Signal: search=yes, ai-train=no. O sinal expressa uma preferência e não bloqueia tecnicamente a cópia.
2. Sitemap com lastmod por URL. content-dates.json registra a data de alteração real do conteúdo; não é regravado com a data do build. Atualizar somente as entradas de páginas modificadas.
3. /sobre/, /contato/, /termos/ e /privacidade/ vinculadas nos rodapés.
4. /llms.txt com resumo e links Markdown.
5. /index.md e versões por página, geradas do conteúdo na compilação. Accept: text/markdown solicita a representação Markdown no servidor Node; HTML continua disponível para navegadores.
6. Link e Vary: Accept emitidos pelo servidor em páginas HTML negociáveis.
7. public/assets/webmcp.js registra get_business_info e list_services por document.modelContext, com fallback para navigator.modelContext quando disponível. Navegadores sem WebMCP continuam funcionando. As ferramentas só leem dados públicos; não preenchem nem enviam formulários.
8. POST /mcp implementa initialize, ping, tools/list, tools/call, resources/list e resources/read. O cartão legado pedido é servido em /.well-known/mcp/server-card.json; um cartão conforme a extensão experimental posterior está em /mcp/server-card. SEP-1649 não é tratado como padrão aprovado atual.
## Fonte pública
public/agent-data.json reúne informações comerciais já apresentadas no site. Ao alterar um serviço, manter essa fonte e as páginas HTML consistentes antes de compilar.
## Build e teste
npm run build
npm test
npm start
O build é estático e não exige Vite ou instalação de bibliotecas. O servidor usa apenas módulos nativos do Node.
## Limites
Somente os recursos estáticos funcionam quando o provedor publica exclusivamente dist. Os itens de HTTP dinâmico precisam de runtime Node; consultar HOSTINGER.md.
Não há promessa de ranqueamento, indexação ou recomendação por IA.
O MCP é público e sem autenticação porque expõe apenas contato e catálogo já públicos. Não oferece tarefas administrativas, dados de clientes, sistema de arquivos, rede externa, envio de mensagem, reserva ou pagamento.
Valida Origin, tipo e tamanho de requisição, argumentos e versão do protocolo. Limite por IP de conexão: 120 requisições MCP por minuto; não confia em X-Forwarded-For. Em proxy compartilhado, esse limite pode ser comum aos clientes; configurar rate limiting no provedor se necessário.
A revisão de protocolo MCP suportada é 2025-06-18. Não anuncia suporte às revisões posteriores.
## Referências
- https://contentsignals.org/
- https://llmstxt.org/
- https://developer.chrome.com/docs/ai/webmcp/updates
- https://modelcontextprotocol.io/specification/2025-06-18/basic/transports
- https://github.com/modelcontextprotocol/modelcontextprotocol/issues/1649
- https://github.com/modelcontextprotocol/ext-server-card

## Resultado da verificação desta sessão
Build concluído para 13 páginas. Os 11 testes passaram no modo TEST_IN_PROCESS=1, que chama os handlers de produção com requisições e respostas em memória. O teste via sockets HTTP foi tentado e bloqueado pelo sandbox (EACCES no loopback); não é reportado como aprovado. WebMCP foi validado por contexto de navegador simulado, não por navegador real. Publicação e HTTP externo ainda precisam ser confirmados.
