# Papelaria Escolar

Sistema simples para administrar uma papelaria de materiais escolares. Usa Express, Sequelize, PostgreSQL no Supabase, UIKit, CSS próprio e uma página extra em React.

## Como iniciar

1. No Supabase, crie um banco PostgreSQL e copie a URI de conexão.
2. Copie `.env.example` para `.env` e preencha a conexão, o e-mail e a senha do administrador e do supervisor. Use e-mails e senhas diferentes para os dois.
3. No terminal, execute `npm install` e depois `npm start`.
4. Acesse `http://localhost:3000`. O servidor cria as tabelas, categorias e materiais de exemplo na primeira execução.
5. Para abrir a página React, em outro terminal rode `npm install --prefix react-extra` e `npm run react`. Abra `http://localhost:5173`. Faça login primeiro no site principal.

Para ver a tela de compras, entre como administrador e abra **Contas da papelaria**. Crie outra conta com o papel **Supervisor** e uma senha. Saia e entre com essa nova conta. Também é possível configurar `SUPERVISOR_EMAIL` e `SUPERVISOR_PASSWORD` no `.env` antes de iniciar o servidor.

## O que o sistema faz

- Depois do login, uma conta comum pode ver os materiais, adicioná-los ao carrinho e finalizar uma compra. A compra cria um pedido, registra todos os itens escolhidos e reduz o estoque.
- Administrador e supervisor podem cadastrar, listar, editar e excluir materiais. O administrador também gerencia as contas; o supervisor acompanha as compras.
- Na tela inicial, cada usuário comum cria sua conta com o e-mail e a senha que escolher. O cadastro público sempre cria o papel `user`.
- Usuário, administrador e supervisor usam o mesmo formulário de login. Depois de entrar, cada perfil recebe seu próprio painel e permissões. Ao abrir ou atualizar o site, ele volta para a tela de login.
- O administrador entra com `ADMIN_EMAIL` e `ADMIN_PASSWORD`. O supervisor entra com `SUPERVISOR_EMAIL` e `SUPERVISOR_PASSWORD`. O administrador pode criar contas de administrador e supervisor na aba **Contas da papelaria**.
- Apenas a conta com papel `supervisor` recebe a aba “Compras dos usuários”. O servidor também bloqueia a rota de vendas para os outros papéis.
- A lista administrativa não mostra o e-mail das contas comuns e não permite alterar e-mail ou senha delas. O administrador pode ver e gerenciar e-mail e redefinir a senha das contas de supervisor. Senhas nunca são exibidas.
- O usuário comum tem o botão **Minha conta** no menu superior. Para mudar e-mail ou senha, informa a senha atual.
- O login usa um token aleatório em cookie HttpOnly, com validade de duas horas. O servidor confere o papel salvo no banco em cada rota protegida. Ao reiniciar o servidor, é necessário entrar novamente.
- Há oito models: User, Profile, Category, Product, Supplier, Customer, Order e OrderItem.
- Associações: User–Profile (1:1), Category–Product, Supplier–Product e Customer–Order (1:N), Order–Product (N:N) usando OrderItem. O cliente que compra é encontrado pelo e-mail da conta.
- A tela React lista os materiais cadastrados.

## Pastas principais

- `server.js`: conexão com Supabase, models, associações, login, autorização e rotas da API.
- `public`: HTML, JavaScript e CSS do painel principal.
- `react-extra`: listagem de materiais feita com React.

## Como explicar o React

Em `react-extra/src.jsx`, `useState` guarda a lista de materiais e as mensagens da tela. `useEffect` busca os materiais na API quando a página abre. O `map` percorre a lista e cria um cartão para cada material. `createRoot` mostra o componente React dentro do HTML.

Uma explicação curta: “Quando a página abre, o `useEffect` pede os materiais ao servidor. A resposta é guardada com `setProdutos`. O React atualiza a tela e o `map` cria um cartão para cada item.”

## Banco e segurança

As tabelas são criadas com `sequelize.sync()`. Configure `DATABASE_URL`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` no `.env`. Não compartilhe esse arquivo: ele contém a senha do banco. As variáveis `SUPERVISOR_EMAIL` e `SUPERVISOR_PASSWORD` são opcionais. As senhas são protegidas com bcrypt; os e-mails são armazenados em letras minúsculas para evitar cadastros duplicados com diferenças de maiúsculas/minúsculas.
