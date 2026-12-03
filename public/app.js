// Elementos principais da página.
const telaLogin = document.querySelector('#auth');
const telaPainel = document.querySelector('#dashboard');
const formularioLogin = document.querySelector('#auth-form');
const formularioRegistro = document.querySelector('#record-form');
const janela = document.querySelector('#edit-modal');

// Dados que usamos enquanto o site está aberto.
let usuario = null;
let tabelas = [];
let tabelaAtual = null;
let registros = [];
let idEmEdicao = null;
let criandoConta = false;

// Envia pedidos para o servidor.
async function chamarServidor(url, opcoes = {}) {
  const resposta = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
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

// Mostra o painel e cria uma aba para cada tabela que a pessoa pode acessar.
async function mostrarPainel() {
  telaLogin.hidden = true;
  telaPainel.hidden = false;

  document.querySelector('#user-area').innerHTML =
    `${limparTexto(usuario.name)} <button id="sair" class="action-button">Sair</button>`;
  document.querySelector('#welcome').textContent = usuario.role === 'admin'
    ? 'Gerencie materiais, categorias, fornecedores e pedidos.'
    : 'Consulte os materiais escolares disponíveis.';

  document.querySelector('#sair').addEventListener('click', sairDaConta);
  document.querySelector('#add-record').hidden = usuario.role !== 'admin';

  tabelas = await chamarServidor('/api/resources');
  const listaAbas = document.querySelector('#tabs');
  const listaPaginas = document.querySelector('#pages');

  listaAbas.innerHTML = '';
  listaPaginas.innerHTML = '';

  tabelas.forEach((tabela, indice) => {
    listaAbas.innerHTML += `
      <button class="tab-button ${indice === 0 ? 'active' : ''}" data-indice="${indice}">
        ${limparTexto(tabela.nome)}
      </button>`;

    listaPaginas.innerHTML += `
      <section id="pagina-${tabela.chave}" class="table-wrap" ${indice === 0 ? '' : 'hidden'}>
        <table>
          <thead id="cabecalho-${tabela.chave}"></thead>
          <tbody id="linhas-${tabela.chave}"></tbody>
        </table>
      </section>`;
  });

  document.querySelectorAll('.tab-button').forEach(botao => {
    botao.addEventListener('click', () => {
      abrirAba(Number(botao.dataset.indice));
    });
  });

  tabelaAtual = tabelas[0];
  await carregarRegistros();
}

// Abre uma aba e carrega os registros dela.
async function abrirAba(indice) {
  tabelaAtual = tabelas[indice];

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

// Busca os registros no servidor e coloca os dados na tabela HTML.
async function carregarRegistros() {
  if (!tabelaAtual) return;

  registros = await chamarServidor(`/api/${tabelaAtual.chave}`);
  const cabecalho = document.querySelector(`#cabecalho-${tabelaAtual.chave}`);
  const linhas = document.querySelector(`#linhas-${tabelaAtual.chave}`);

  cabecalho.innerHTML = `
    <tr>
      <th>ID</th>
      ${tabelaAtual.campos.map(campo => `<th>${limparTexto(nomeDoCampo(campo))}</th>`).join('')}
      ${usuario.role === 'admin' ? '<th>Ações</th>' : ''}
    </tr>`;

  if (registros.length === 0) {
    linhas.innerHTML = '<tr><td>Não há registros ainda.</td></tr>';
    return;
  }

  linhas.innerHTML = registros.map(registro => `
    <tr>
      <td>${registro.id}</td>
      ${tabelaAtual.campos.map(campo => `<td>${limparTexto(registro[campo])}</td>`).join('')}
      ${usuario.role === 'admin' ? `
        <td>
          <button class="action-button editar" data-id="${registro.id}">Editar</button>
          <button class="action-button delete-button excluir" data-id="${registro.id}">Excluir</button>
        </td>` : ''}
    </tr>`).join('');

  document.querySelectorAll('.editar').forEach(botao => {
    botao.addEventListener('click', () => abrirFormulario(Number(botao.dataset.id)));
  });

  document.querySelectorAll('.excluir').forEach(botao => {
    botao.addEventListener('click', () => excluirRegistro(botao.dataset.id));
  });
}

// Cria os campos do formulário para adicionar ou editar.
function abrirFormulario(id = null) {
  idEmEdicao = id;
  const registro = registros.find(item => item.id === id) || {};
  const campos = [...tabelaAtual.campos];

  if (tabelaAtual.chave === 'users' && id === null) campos.push('password');

  document.querySelector('#modal-title').textContent = id ? 'Editar registro' : 'Novo registro';
  document.querySelector('#record-fields').innerHTML = campos.map(campo => `
    <div class="form-field">
      <label for="campo-${campo}">${limparTexto(nomeDoCampo(campo))}</label>
      <input id="campo-${campo}" name="${campo}" type="${tipoDoCampo(campo)}"
        value="${limparTexto(registro[campo])}"
        ${campo === 'password' ? 'required' : ''}
        ${tipoDoCampo(campo) === 'number' ? `step="${passoDoCampo(campo)}"` : ''}>
    </div>`).join('');

  janela.showModal();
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
}

// Alterna entre entrar e criar uma conta.
document.querySelector('#show-login').addEventListener('click', () => {
  criandoConta = false;
  document.querySelector('#name-field').hidden = true;
});

document.querySelector('#show-register').addEventListener('click', () => {
  criandoConta = true;
  document.querySelector('#name-field').hidden = false;
});

// Envia os dados de login ou cadastro para o servidor.
formularioLogin.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formularioLogin));
  const rota = criandoConta ? '/api/register' : '/api/login';

  try {
    usuario = await chamarServidor(rota, {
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

// Mantém a sessão quando a página é atualizada.
chamarServidor('/api/me').then(pessoa => {
  if (pessoa) {
    usuario = pessoa;
    mostrarPainel();
  }
}).catch(() => { });
