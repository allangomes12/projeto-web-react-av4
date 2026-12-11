// Elementos principais da página.
const telaLogin = document.querySelector('#auth');
const telaPainel = document.querySelector('#dashboard');
const formularioLogin = document.querySelector('#auth-form');
const formularioCadastro = document.querySelector('#register-form');
const formularioRegistro = document.querySelector('#record-form');
const formularioConta = document.querySelector('#account-form');
const janela = document.querySelector('#edit-modal');
const janelaConta = document.querySelector('#account-modal');

// Dados que usamos enquanto o site está aberto.
let usuario = null;
let tabelas = [];
let tabelaAtual = null;
let registros = [];
let idEmEdicao = null;
let carrinho = [];

// Envia pedidos para o servidor.
async function chamarServidor(url, opcoes = {}) {
  const resposta = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...opcoes
  });
  const dados = await resposta.json();

  if (!resposta.ok) throw new Error(dados.error || 'Aconteceu um erro.');
  return dados;
}

// Escapa texto antes de colocar conteúdo do banco na página.
function limparTexto(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, caractere => {
    const simbolos = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return simbolos[caractere];
  });
}

function mostrarMensagem(texto, deuErro = false) {
  const aviso = document.querySelector('#toast');
  aviso.textContent = texto;
  aviso.className = deuErro ? 'toast error' : 'toast';
  aviso.hidden = false;
  setTimeout(() => aviso.hidden = true, 3000);
}

function nomeDoCampo(campo) {
  const nomes = {
    name: 'Nome',
    email: 'E-mail',
    role: 'Permissão',
    password: 'Senha',
    phone: 'Telefone',
    address: 'Endereço',
    description: 'Descrição',
    price: 'Preço (R$)',
    stock: 'Estoque',
    CategoryId: 'ID da categoria',
    SupplierId: 'ID do fornecedor',
    UserId: 'ID do usuário',
    orderDate: 'Data do pedido',
    status: 'Situação',
    total: 'Total (R$)',
    CustomerId: 'ID do aluno/responsável',
    quantity: 'Quantidade',
    unitPrice: 'Preço unitário (R$)',
    OrderId: 'ID do pedido',
    ProductId: 'ID do material'
  };

  return nomes[campo] || campo;
}

function nomeDoPapel(papel) {
  const nomes = { user: 'Usuário', admin: 'Administrador', supervisor: 'Supervisor' };
  return nomes[papel] || papel;
}

// Mostra o painel e cria uma aba para cada tabela que a pessoa pode acessar.
async function mostrarPainel() {
  telaLogin.hidden = true;
  telaPainel.hidden = false;

  document.querySelector('#user-area').innerHTML =
    `${limparTexto(usuario.name)} <span class="uk-label">${nomeDoPapel(usuario.role)}</span>
    ${usuario.role === 'user' ? '<button id="account-button" class="action-button uk-button uk-button-text">Minha conta</button>' : ''}
    <button id="sair" class="action-button uk-button uk-button-text">Sair</button>`;

  if (usuario.role === 'admin') {
    document.querySelector('#welcome').textContent = 'Gerencie contas, materiais, categorias e fornecedores.';
  } else if (usuario.role === 'supervisor') {
    document.querySelector('#welcome').textContent = 'Gerencie a papelaria e consulte as compras dos usuários.';
  } else {
    document.querySelector('#welcome').textContent = 'Consulte e compre materiais escolares.';
  }

  document.querySelector('#sair').addEventListener('click', sairDaConta);
  const botaoConta = document.querySelector('#account-button');
  if (botaoConta) botaoConta.addEventListener('click', abrirMinhaConta);
  document.querySelector('#add-record').hidden = true;

  tabelas = await chamarServidor('/api/resources');
  if (usuario.role === 'supervisor') {
    tabelas.push({ chave: 'sales', nome: 'Compras dos usuários', campos: [] });
  }
  const listaAbas = document.querySelector('#tabs');
  const listaPaginas = document.querySelector('#pages');

  listaAbas.innerHTML = '';
  listaPaginas.innerHTML = '';

  tabelas.forEach((tabela, indice) => {
    listaAbas.innerHTML += `
      <button class="tab-button uk-button uk-button-default ${indice === 0 ? 'active' : ''}" data-indice="${indice}">
        ${limparTexto(tabela.nome)}
      </button>`;

    if (tabela.chave === 'sales') {
      listaPaginas.innerHTML += `
        <section id="pagina-sales" class="table-wrap" ${indice === 0 ? '' : 'hidden'}>
          <p>Esta tela é exclusiva para o supervisor da papelaria.</p>
          <table class="uk-table uk-table-divider uk-table-small">
            <thead><tr><th>Data</th><th>Comprador</th><th>Materiais comprados</th><th>Total</th></tr></thead>
            <tbody id="sales-rows"></tbody>
          </table>
        </section>`;
    } else {
      listaPaginas.innerHTML += `
        <section id="pagina-${tabela.chave}" class="table-wrap" ${indice === 0 ? '' : 'hidden'}>
          <table class="uk-table uk-table-divider uk-table-small">
            <thead id="cabecalho-${tabela.chave}"></thead>
            <tbody id="linhas-${tabela.chave}"></tbody>
          </table>
          ${usuario.role === 'user' && tabela.chave === 'products' ? `
            <section class="cart-box">
              <h2>Meu carrinho</h2>
              <div id="cart-items"></div>
              <p class="cart-total">Total: R$ <span id="cart-total">0,00</span></p>
              <button id="finish-purchase" class="button uk-button uk-button-primary" disabled>
                Finalizar compra
              </button>
            </section>` : ''}
        </section>`;
    }
  });

  document.querySelectorAll('.tab-button').forEach(botao => {
    botao.addEventListener('click', () => {
      abrirAba(Number(botao.dataset.indice));
    });
  });

  tabelaAtual = tabelas[0];
  atualizarBotaoAdicionar();
  await carregarRegistros();
}

// Abre uma aba e carrega os registros dela.
async function abrirAba(indice) {
  tabelaAtual = tabelas[indice];
  atualizarBotaoAdicionar();

  document.querySelectorAll('.tab-button').forEach(botao => {
    botao.classList.remove('active');
  });
  document.querySelectorAll('.tab-button')[indice].classList.add('active');

  document.querySelectorAll('#pages section').forEach(pagina => {
    pagina.hidden = true;
  });
  document.querySelector(`#pagina-${tabelaAtual.chave}`).hidden = false;

  await carregarRegistros();
}

function atualizarBotaoAdicionar() {
  const podeAdicionarComoEquipe = ['admin', 'supervisor'].includes(usuario.role)
    && tabelaAtual?.chave !== 'sales';
  document.querySelector('#add-record').hidden = !podeAdicionarComoEquipe;
}

// Busca os registros no servidor e coloca os dados na tabela HTML.
async function carregarRegistros() {
  if (!tabelaAtual) return;

  if (tabelaAtual.chave === 'sales') {
    await carregarCompras();
    return;
  }

  registros = await chamarServidor(`/api/${tabelaAtual.chave}`);
  const cabecalho = document.querySelector(`#cabecalho-${tabelaAtual.chave}`);
  const linhas = document.querySelector(`#linhas-${tabelaAtual.chave}`);

  cabecalho.innerHTML = `
    <tr>
      <th>ID</th>
      ${tabelaAtual.campos.map(campo => `<th>${limparTexto(nomeDoCampo(campo))}</th>`).join('')}
      ${usuario.role !== 'user' || tabelaAtual.chave === 'products' ? '<th>Ações</th>' : ''}
    </tr>`;

  if (registros.length === 0) {
    linhas.innerHTML = '<tr><td>Não há registros ainda.</td></tr>';
    if (usuario.role === 'user' && tabelaAtual.chave === 'products') atualizarCarrinho();
    return;
  }

  linhas.innerHTML = registros.map(registro => `
    <tr>
      <td>${registro.id}</td>
      ${tabelaAtual.campos.map(campo => `<td>${limparTexto(registro[campo])}</td>`).join('')}
      ${['admin', 'supervisor'].includes(usuario.role) ? `
        <td>
          <button class="action-button uk-button uk-button-text editar" data-id="${registro.id}">Editar</button>
          <button class="action-button delete-button uk-button uk-button-text excluir" data-id="${registro.id}">Excluir</button>
        </td>` : ''}
      ${usuario.role === 'user' && tabelaAtual.chave === 'products' ? `
        <td><button class="button uk-button uk-button-primary adicionar" data-id="${registro.id}" ${registro.stock < 1 ? 'disabled' : ''}>Adicionar</button></td>` : ''}
    </tr>`).join('');

  document.querySelectorAll('.editar').forEach(botao => {
    botao.addEventListener('click', () => abrirFormulario(Number(botao.dataset.id)));
  });

  document.querySelectorAll('.excluir').forEach(botao => {
    botao.addEventListener('click', () => excluirRegistro(botao.dataset.id));
  });

  document.querySelectorAll('.adicionar').forEach(botao => {
    botao.addEventListener('click', () => adicionarAoCarrinho(botao.dataset.id));
  });

  if (usuario.role === 'user' && tabelaAtual.chave === 'products') atualizarCarrinho();
}

// Busca as compras. A API aceita apenas a conta supervisor.
async function carregarCompras() {
  const compras = await chamarServidor('/api/sales');
  const linhas = document.querySelector('#sales-rows');

  if (compras.length === 0) {
    linhas.innerHTML = '<tr><td colspan="4">Ainda não há compras registradas.</td></tr>';
    return;
  }

  linhas.innerHTML = compras.map(compra => {
    const cliente = compra.Customer || { name: 'Cliente não informado', email: '' };
    const produtosComprados = compra.Products || [];
    const materiais = produtosComprados.map(produto =>
      `${limparTexto(produto.name)} (qtd. ${produto.OrderItem.quantity})`
    ).join(', ');

    return `<tr>
      <td>${limparTexto(compra.orderDate)}</td>
      <td>${limparTexto(cliente.name)}<br>${limparTexto(cliente.email)}</td>
      <td>${materiais}</td>
      <td>R$ ${Number(compra.total).toFixed(2)}</td>
    </tr>`;
  }).join('');
}

// Adiciona um material ao carrinho. Clicar novamente aumenta a quantidade.
function adicionarAoCarrinho(idProduto) {
  const produto = registros.find(item => item.id === Number(idProduto));
  let itemCarrinho = carrinho.find(item => item.productId === produto.id);

  if (!itemCarrinho) {
    itemCarrinho = {
      productId: produto.id,
      name: produto.name,
      price: Number(produto.price),
      quantity: 0
    };
    carrinho.push(itemCarrinho);
  }

  if (itemCarrinho.quantity >= produto.stock) {
    mostrarMensagem('Não há mais unidades desse material no estoque.', true);
    return;
  }

  itemCarrinho.quantity += 1;
  atualizarCarrinho();
  mostrarMensagem('Material adicionado ao carrinho.');
}

// Desenha os materiais escolhidos e calcula o total.
function atualizarCarrinho() {
  const lista = document.querySelector('#cart-items');
  if (!lista) return;

  if (carrinho.length === 0) {
    lista.innerHTML = '<p>Seu carrinho está vazio.</p>';
  } else {
    lista.innerHTML = carrinho.map(item => `
      <div class="cart-item">
        <span>${limparTexto(item.name)} — ${item.quantity} x R$ ${item.price.toFixed(2)}</span>
        <div>
          <button class="cart-change" data-id="${item.productId}" data-change="-1">−</button>
          <button class="cart-change" data-id="${item.productId}" data-change="1">+</button>
          <button class="cart-remove" data-id="${item.productId}">Remover</button>
        </div>
      </div>`).join('');
  }

  const total = carrinho.reduce((soma, item) => soma + item.price * item.quantity, 0);
  document.querySelector('#cart-total').textContent = total.toFixed(2).replace('.', ',');
  document.querySelector('#finish-purchase').disabled = carrinho.length === 0;

  document.querySelectorAll('.cart-change').forEach(botao => {
    botao.addEventListener('click', () => mudarQuantidade(botao.dataset.id, Number(botao.dataset.change)));
  });
  document.querySelectorAll('.cart-remove').forEach(botao => {
    botao.addEventListener('click', () => removerDoCarrinho(botao.dataset.id));
  });
}

function mudarQuantidade(idProduto, mudanca) {
  const item = carrinho.find(produto => produto.productId === Number(idProduto));
  const produto = registros.find(registro => registro.id === Number(idProduto));
  const novaQuantidade = item.quantity + mudanca;

  if (novaQuantidade > produto.stock) {
    mostrarMensagem('Não há mais unidades desse material no estoque.', true);
    return;
  }
  if (novaQuantidade < 1) {
    removerDoCarrinho(idProduto);
    return;
  }

  item.quantity = novaQuantidade;
  atualizarCarrinho();
}

function removerDoCarrinho(idProduto) {
  carrinho = carrinho.filter(item => item.productId !== Number(idProduto));
  atualizarCarrinho();
}

// Envia os itens do carrinho e atualiza o estoque após a compra.
async function finalizarCompra() {
  try {
    await chamarServidor('/api/purchases', {
      method: 'POST',
      body: JSON.stringify({
        items: carrinho.map(item => ({
          productId: item.productId,
          quantity: item.quantity
        }))
      })
    });
    carrinho = [];
    atualizarCarrinho();
    mostrarMensagem('Compra finalizada!');
    await carregarRegistros();
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  }
}

// Cria os campos do formulário para adicionar ou editar.
function abrirFormulario(id = null) {
  idEmEdicao = id;
  const registro = registros.find(item => item.id === id) || {};
  const campos = [...tabelaAtual.campos];

  const usuarioComum = tabelaAtual.chave === 'users' && id !== null && registro.role === 'user';
  if (usuarioComum) {
    const indiceEmail = campos.indexOf('email');
    if (indiceEmail !== -1) campos.splice(indiceEmail, 1);
  } else if (tabelaAtual.chave === 'users') {
    campos.push('password');
  }

  document.querySelector('#modal-title').textContent = id ? 'Editar registro' : 'Novo registro';
  document.querySelector('#record-fields').innerHTML = campos.map(campo => {
    if (campo === 'role') {
      let opcoesPapel = ['supervisor', 'admin'];
      if (id !== null && registro.role === 'user') opcoesPapel = ['user'];
      if (id !== null && registro.role !== 'user') opcoesPapel = ['user', 'supervisor', 'admin'];

      return `<div class="form-field">
        <label for="campo-role">Permissão da conta</label>
        <select id="campo-role" name="role" class="uk-select">
          ${opcoesPapel.map(papel => `<option value="${papel}" ${registro.role === papel || (id === null && papel === 'supervisor') ? 'selected' : ''}>${nomeDoPapel(papel)}</option>`).join('')}
        </select>
      </div>`;
    }

    return `<div class="form-field">
      <label for="campo-${campo}">${limparTexto(nomeDoCampo(campo))}${usuarioComum && campo === 'name' ? ' (somente visualização)' : ''}</label>
      <input id="campo-${campo}" name="${campo}" class="uk-input" type="${tipoDoCampo(campo)}"
        value="${limparTexto(registro[campo])}"
        ${usuarioComum && campo === 'name' ? 'readonly' : ''}
        ${campo === 'password' && id === null ? 'required' : ''}
        ${tipoDoCampo(campo) === 'number' ? `step="${passoDoCampo(campo)}"` : ''}>
    </div>`;
  }).join('');

  janela.showModal();
}

async function abrirMinhaConta() {
  try {
    const conta = await chamarServidor('/api/account');
    document.querySelector('#account-name').textContent = conta.name;
    document.querySelector('#account-email').textContent = conta.email;
    formularioConta.reset();
    document.querySelector('#account-error').textContent = '';
    janelaConta.showModal();
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  }
}

function tipoDoCampo(campo) {
  if (campo === 'password') return 'password';
  if (campo === 'email') return 'email';
  if ([
    'price', 'total', 'unitPrice', 'stock', 'quantity',
    'CategoryId', 'SupplierId', 'UserId', 'CustomerId', 'OrderId', 'ProductId'
  ].includes(campo)) return 'number';
  if (campo === 'orderDate') return 'date';
  return 'text';
}

function passoDoCampo(campo) {
  if (['price', 'total', 'unitPrice'].includes(campo)) return '0.01';
  return '1';
}

async function excluirRegistro(id) {
  if (!confirm('Tem certeza que deseja excluir?')) return;

  try {
    await chamarServidor(`/api/${tabelaAtual.chave}/${id}`, { method: 'DELETE' });
    mostrarMensagem('Registro excluído.');
    await carregarRegistros();
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  }
}

async function sairDaConta() {
  await chamarServidor('/api/logout', { method: 'POST' });
  usuario = null;
  telaLogin.hidden = false;
  telaPainel.hidden = true;
  document.querySelector('#user-area').innerHTML = '';
  mostrarFormularioLogin();
}

function mostrarFormularioLogin() {
  formularioLogin.hidden = false;
  formularioCadastro.hidden = true;
  document.querySelector('#show-register').hidden = false;
  document.querySelector('#auth-message').textContent = '';
}

document.querySelector('#show-register').addEventListener('click', () => {
  formularioLogin.hidden = true;
  formularioCadastro.hidden = false;
  document.querySelector('#show-register').hidden = true;
  document.querySelector('#auth-message').textContent = '';
});

document.querySelector('#show-login').addEventListener('click', mostrarFormularioLogin);

// Envia o e-mail e a senha para entrar no sistema.
formularioLogin.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formularioLogin));

  try {
    await prepararTelaInicial;
    usuario = await chamarServidor('/api/login', {
      method: 'POST',
      body: JSON.stringify(dados)
    });
    await mostrarPainel();
  } catch (erro) {
    document.querySelector('#auth-message').textContent = erro.message;
  }
});

// Cria uma conta comum. O formulário não permite escolher privilégios.
formularioCadastro.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formularioCadastro));

  try {
    await prepararTelaInicial;
    usuario = await chamarServidor('/api/register', {
      method: 'POST',
      body: JSON.stringify(dados)
    });
    await mostrarPainel();
  } catch (erro) {
    document.querySelector('#auth-message').textContent = erro.message;
  }
});

document.querySelector('#add-record').addEventListener('click', () => abrirFormulario());
document.querySelector('#cancel-modal').addEventListener('click', () => janela.close());
document.querySelector('#close-account').addEventListener('click', () => janelaConta.close());
document.querySelector('#dashboard').addEventListener('click', evento => {
  if (evento.target.id === 'finish-purchase') finalizarCompra();
});

formularioConta.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formularioConta));

  try {
    const conta = await chamarServidor('/api/account', {
      method: 'PUT',
      body: JSON.stringify(dados)
    });
    document.querySelector('#account-email').textContent = conta.email;
    formularioConta.reset();
    janelaConta.close();
    mostrarMensagem('Sua conta foi atualizada.');
  } catch (erro) {
    document.querySelector('#account-error').textContent = erro.message;
  }
});

// Salva um registro novo ou as alterações de um registro.
formularioRegistro.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formularioRegistro));
  const rota = idEmEdicao
    ? `/api/${tabelaAtual.chave}/${idEmEdicao}`
    : `/api/${tabelaAtual.chave}`;

  try {
    await chamarServidor(rota, {
      method: idEmEdicao ? 'PUT' : 'POST',
      body: JSON.stringify(dados)
    });
    janela.close();
    mostrarMensagem('Registro salvo.');
    await carregarRegistros();
  } catch (erro) {
    mostrarMensagem(erro.message, true);
  }
});

// A página inicial sempre mostra o login compartilhado.
// O endpoint encerra um token antigo para não reabrir direto no painel anterior.
const prepararTelaInicial = chamarServidor('/api/logout', { method: 'POST' }).catch(() => { });
mostrarFormularioLogin();
