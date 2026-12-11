// Importa as ferramentas que o servidor vai usar.
require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { Sequelize, DataTypes } = require('sequelize');

// Confere se a URL do banco foi preenchida antes de iniciar o Sequelize.
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
  console.log('Configure DATABASE_URL no arquivo .env com a URL PostgreSQL do Supabase.');
  process.exit(1);
}

// Conecta o Sequelize ao banco PostgreSQL do Supabase.
const sequelize = new Sequelize(databaseUrl, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    ssl: { require: true, rejectUnauthorized: false }
  }
});

// MODELS: cada model representa uma tabela do banco.
const User = sequelize.define('User', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.STRING, defaultValue: 'user' }
});

const Profile = sequelize.define('Profile', {
  phone: DataTypes.STRING,
  address: DataTypes.STRING
});

const Category = sequelize.define('Category', {
  name: { type: DataTypes.STRING, allowNull: false },
  description: DataTypes.TEXT
});

const Product = sequelize.define('Product', {
  name: { type: DataTypes.STRING, allowNull: false },
  price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  stock: { type: DataTypes.INTEGER, defaultValue: 0 },
  description: DataTypes.TEXT
});

const Supplier = sequelize.define('Supplier', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: DataTypes.STRING,
  phone: DataTypes.STRING
});

const Customer = sequelize.define('Customer', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: DataTypes.STRING,
  phone: DataTypes.STRING
});

const Order = sequelize.define('Order', {
  orderDate: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  status: { type: DataTypes.STRING, defaultValue: 'aberto' },
  total: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 }
});

const OrderItem = sequelize.define('OrderItem', {
  quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
  unitPrice: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 }
});

// ASSOCIAÇÕES entre as tabelas.
User.hasOne(Profile);
Profile.belongsTo(User);

Category.hasMany(Product);
Product.belongsTo(Category);

Supplier.hasMany(Product);
Product.belongsTo(Supplier);

Customer.hasMany(Order);
Order.belongsTo(Customer);

Order.belongsToMany(Product, { through: OrderItem });
Product.belongsToMany(Order, { through: OrderItem });

// A lista ajuda o mesmo código a montar as telas CRUD para cada tabela.
const tabelas = {
  users: {
    model: User,
    nome: 'Contas da papelaria',
    campos: ['name', 'email', 'role'],
    podeListar: ['admin'],
    podeAlterar: ['admin']
  },
  profiles: {
    model: Profile,
    nome: 'Perfis dos usuários',
    campos: ['phone', 'address', 'UserId'],
    podeListar: ['admin'],
    podeAlterar: ['admin']
  },
  categories: {
    model: Category,
    nome: 'Categorias de materiais',
    campos: ['name', 'description'],
    podeListar: ['admin', 'supervisor'],
    podeAlterar: ['admin', 'supervisor']
  },
  products: {
    model: Product,
    nome: 'Materiais escolares',
    campos: ['name', 'price', 'stock', 'description', 'CategoryId', 'SupplierId'],
    podeListar: ['user', 'admin', 'supervisor'],
    podeAlterar: ['admin', 'supervisor']
  },
  suppliers: {
    model: Supplier,
    nome: 'Fornecedores da papelaria',
    campos: ['name', 'email', 'phone'],
    podeListar: ['admin', 'supervisor'],
    podeAlterar: ['admin', 'supervisor']
  },
  customers: {
    model: Customer,
    nome: 'Alunos e responsáveis',
    campos: ['name', 'email', 'phone'],
    podeListar: ['supervisor'],
    podeAlterar: ['supervisor']
  },
  orders: {
    model: Order,
    nome: 'Pedidos da papelaria',
    campos: ['orderDate', 'status', 'total', 'CustomerId'],
    podeListar: ['supervisor'],
    podeAlterar: ['supervisor']
  },
  orderItems: {
    model: OrderItem,
    nome: 'Materiais de cada pedido',
    campos: ['quantity', 'unitPrice', 'OrderId', 'ProductId'],
    podeListar: ['supervisor'],
    podeAlterar: ['supervisor']
  }
};

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Guarda os tokens ativos enquanto o servidor estiver ligado.
const tokensAtivos = new Map();
const duracaoToken = 2 * 60 * 60 * 1000;

function criarToken(usuario, res) {
  const token = crypto.randomBytes(32).toString('hex');
  tokensAtivos.set(token, {
    idUsuario: usuario.id,
    expiraEm: Date.now() + duracaoToken
  });

  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: duracaoToken,
    path: '/'
  });
}

function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function buscarUsuarioPorEmail(email) {
  return User.findOne({
    where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), normalizarEmail(email))
  });
}

function pegarToken(req) {
  const autorizacao = req.headers.authorization;

  if (autorizacao && autorizacao.startsWith('Bearer ')) {
    return autorizacao.slice(7);
  }

  const cookies = req.headers.cookie || '';
  const cookieToken = cookies.split(';').find(cookie => cookie.trim().startsWith('token='));
  return cookieToken ? cookieToken.trim().slice(6) : null;
}

// Verifica se o usuário entrou no sistema.
async function verificarLogin(req, res, next) {
  const token = pegarToken(req);
  const dadosToken = token && tokensAtivos.get(token);

  if (!dadosToken || dadosToken.expiraEm < Date.now()) {
    if (token) tokensAtivos.delete(token);
    return res.status(401).json({ error: 'Entre no sistema primeiro.' });
  }

  try {
    const usuario = await User.findByPk(dadosToken.idUsuario);
    if (!usuario) {
      tokensAtivos.delete(token);
      return res.status(401).json({ error: 'Esta conta não existe mais.' });
    }

    // Lê o papel atual no banco para aplicar a autorização em cada pedido.
    req.usuario = {
      id: usuario.id,
      name: usuario.name,
      email: usuario.email,
      role: usuario.role
    };
    req.token = token;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Não foi possível confirmar sua conta.' });
  }
}

// Permite que a rota seja usada apenas pelos papéis informados.
function verificarPapel(...papeisPermitidos) {
  return (req, res, next) => {
    if (!papeisPermitidos.includes(req.usuario.role)) {
      return res.status(403).json({ error: 'Você não tem permissão para acessar esta função.' });
    }
    next();
  };
}

// O cadastro público sempre cria uma conta comum.
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Preencha os campos. A senha precisa ter 6 caracteres.' });
    }

    const emailNormalizado = normalizarEmail(email);
    if (await buscarUsuarioPorEmail(emailNormalizado)) {
      return res.status(409).json({ error: 'Esse e-mail já está cadastrado.' });
    }

    const senhaCriptografada = await bcrypt.hash(password, 10);
    const usuario = await User.create({
      name,
      email: emailNormalizado,
      password: senhaCriptografada,
      role: 'user'
    });

    criarToken(usuario, res);
    res.status(201).json({
      id: usuario.id,
      name: usuario.name,
      role: usuario.role
    });
  } catch (error) {
    res.status(400).json({ error: 'Não foi possível criar a conta. Confira se o e-mail já está cadastrado.' });
  }
});

// Confere o e-mail e a senha para entrar.
app.post('/api/login', async (req, res) => {
  const usuario = await buscarUsuarioPorEmail(req.body.email);

  if (!usuario || !await bcrypt.compare(req.body.password || '', usuario.password)) {
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }

  criarToken(usuario, res);
  res.json({
    id: usuario.id,
    name: usuario.name,
    role: usuario.role
  });
});

// O navegador usa essa rota para saber quem está conectado.
app.get('/api/me', verificarLogin, (req, res) => {
  res.json(req.usuario);
});

// Sai da conta.
app.post('/api/logout', (req, res) => {
  const token = pegarToken(req);
  if (token) tokensAtivos.delete(token);
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  });
  res.json({ ok: true });
});

// O usuário consulta apenas os dados da própria conta.
app.get('/api/account', verificarLogin, verificarPapel('user'), (req, res) => {
  res.json({ name: req.usuario.name, email: req.usuario.email });
});

// Para mudar e-mail ou senha, o usuário precisa confirmar a senha atual.
app.put('/api/account', verificarLogin, verificarPapel('user'), async (req, res) => {
  try {
    const usuario = await User.findByPk(req.usuario.id);
    const { currentPassword, newEmail, newPassword } = req.body;

    if (!currentPassword || !await bcrypt.compare(currentPassword, usuario.password)) {
      return res.status(401).json({ error: 'A senha atual está incorreta.' });
    }

    if (!newEmail && !newPassword) {
      return res.status(400).json({ error: 'Informe um novo e-mail ou uma nova senha.' });
    }

    if (newEmail) {
      const emailNormalizado = newEmail.trim().toLowerCase();
      const contaComMesmoEmail = await buscarUsuarioPorEmail(emailNormalizado);

      if (contaComMesmoEmail && contaComMesmoEmail.id !== usuario.id) {
        return res.status(409).json({ error: 'Esse e-mail já está sendo usado.' });
      }

      usuario.email = emailNormalizado;
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'A nova senha precisa ter pelo menos 6 caracteres.' });
      }
      usuario.password = await bcrypt.hash(newPassword, 10);
    }

    await usuario.save();
    for (const [token, dados] of tokensAtivos) {
      if (dados.idUsuario === usuario.id) tokensAtivos.delete(token);
    }
    criarToken(usuario, res);
    res.json({ name: usuario.name, email: usuario.email });
  } catch (error) {
    res.status(400).json({ error: 'Não foi possível atualizar a conta.' });
  }
});

// Um usuário comum pode comprar um ou mais materiais de uma vez.
app.post('/api/purchases', verificarLogin, verificarPapel('user'), async (req, res) => {
  try {
    const itens = req.body.items;

    if (!Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({ error: 'Adicione materiais ao carrinho primeiro.' });
    }

    const pedido = await sequelize.transaction(async transaction => {
      const usuario = await User.findByPk(req.usuario.id, { transaction });
      let cliente = await Customer.findOne({
        where: { email: usuario.email },
        transaction
      });

      if (!cliente) {
        cliente = await Customer.create({
          name: usuario.name,
          email: usuario.email
        }, { transaction });
      }

      const materiaisDaCompra = [];
      let total = 0;

      for (const item of itens) {
        const produto = await Product.findByPk(item.productId, { transaction });
        const quantidade = Number(item.quantity);

        if (!produto) throw new Error('Um dos materiais não foi encontrado.');
        if (!Number.isInteger(quantidade) || quantidade < 1) {
          throw new Error('Confira a quantidade dos materiais.');
        }
        if (produto.stock < quantidade) {
          throw new Error(`Estoque insuficiente para ${produto.name}.`);
        }

        materiaisDaCompra.push({ produto, quantidade });
        total += Number(produto.price) * quantidade;
      }

      const novoPedido = await Order.create({
        CustomerId: cliente.id,
        status: 'pago',
        total: total.toFixed(2)
      }, { transaction });

      for (const item of materiaisDaCompra) {
        await OrderItem.create({
          OrderId: novoPedido.id,
          ProductId: item.produto.id,
          quantity: item.quantidade,
          unitPrice: item.produto.price
        }, { transaction });

        item.produto.stock -= item.quantidade;
        await item.produto.save({ transaction });
      }

      return novoPedido;
    });

    res.status(201).json({ message: 'Compra registrada.', pedido });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Não foi possível concluir a compra.' });
  }
});

// Apenas o papel supervisor pode consultar as compras realizadas.
app.get('/api/sales', verificarLogin, verificarPapel('supervisor'), async (req, res) => {
  try {
    const vendas = await Order.findAll({
      include: [
        { model: Customer, attributes: ['name', 'email'] },
        {
          model: Product,
          attributes: ['name'],
          through: { attributes: ['quantity', 'unitPrice'] }
        }
      ],
      order: [['id', 'DESC']]
    });

    res.json(vendas);
  } catch (error) {
    console.error('Erro ao carregar as compras:', error.message);
    res.status(500).json({ error: 'Não foi possível carregar as compras.' });
  }
});

// Informa à página quais tabelas o usuário pode ver.
app.get('/api/resources', verificarLogin, (req, res) => {
  const lista = Object.entries(tabelas)
    .filter(([chave, tabela]) => tabela.podeListar.includes(req.usuario.role))
    .map(([chave, tabela]) => ({
      chave,
      nome: tabela.nome,
      campos: tabela.campos
    }));

  res.json(lista);
});

// Cria as rotas de listar, adicionar, editar e excluir para cada tabela.
for (const chave in tabelas) {
  const tabela = tabelas[chave];

  // LISTAR registros.
  app.get(`/api/${chave}`, verificarLogin, verificarPapel(...tabela.podeListar), async (req, res) => {
    try {
      const opcoes = { order: [['id', 'DESC']] };
      if (chave === 'users') {
        opcoes.attributes = { exclude: ['password'] };
      }
      const registros = await tabela.model.findAll(opcoes);

      if (chave === 'users') {
        const contasSemSenhas = registros.map(registro => {
          const conta = registro.toJSON();
          if (conta.role === 'user') conta.email = 'Privado';
          return conta;
        });
        return res.json(contasSemSenhas);
      }

      res.json(registros);
    } catch (error) {
      console.error(`Erro ao listar ${chave}:`, error.message);
      res.status(500).json({ error: 'Não foi possível carregar os registros.' });
    }
  });

  // ADICIONAR registro.
  app.post(`/api/${chave}`, verificarLogin, verificarPapel(...tabela.podeAlterar), async (req, res) => {
    try {
      const dados = {};
      tabela.campos.forEach(campo => {
        dados[campo] = req.body[campo] ?? null;
      });

      if (chave === 'users') {
        if (!['admin', 'supervisor'].includes(req.body.role)) {
          return res.status(400).json({ error: 'Contas comuns são criadas pelo formulário de cadastro.' });
        }
        if (!req.body.password) {
          return res.status(400).json({ error: 'Informe uma senha para a conta.' });
        }
        dados.email = String(req.body.email || '').trim().toLowerCase();
        dados.password = await bcrypt.hash(req.body.password, 10);
      }

      const registro = await tabela.model.create(dados);
      const resposta = registro.toJSON();
      if (chave === 'users') delete resposta.password;
      res.status(201).json(resposta);
    } catch (error) {
      res.status(400).json({ error: 'Confira os dados preenchidos.' });
    }
  });

  // EDITAR registro.
  app.put(`/api/${chave}/:id`, verificarLogin, verificarPapel(...tabela.podeAlterar), async (req, res) => {
    try {
      const registro = await tabela.model.findByPk(req.params.id);

      if (!registro) {
        return res.status(404).json({ error: 'Registro não encontrado.' });
      }

      if (chave === 'users' && registro.role === 'user'
        && (req.body.email !== undefined || req.body.password !== undefined)) {
        return res.status(403).json({ error: 'O usuário altera o próprio e-mail e senha na área Minha conta.' });
      }

      if (chave === 'users' && registro.role === 'user'
        && req.body.name !== undefined && req.body.name !== registro.name) {
        return res.status(403).json({ error: 'O nome de uma conta comum não pode ser alterado pelo administrador.' });
      }

      if (chave === 'users' && registro.role === 'user'
        && req.body.role && req.body.role !== 'user') {
        return res.status(403).json({ error: 'Crie uma conta separada para administrador ou supervisor.' });
      }

      tabela.campos.forEach(campo => {
        if (req.body[campo] !== undefined) {
          registro[campo] = req.body[campo];
        }
      });

      if (chave === 'users' && req.body.password) {
        registro.password = await bcrypt.hash(req.body.password, 10);
      }

      if (chave === 'users' && req.body.email) {
        const emailNormalizado = normalizarEmail(req.body.email);
        const contaComMesmoEmail = await buscarUsuarioPorEmail(emailNormalizado);
        if (contaComMesmoEmail && contaComMesmoEmail.id !== registro.id) {
          return res.status(409).json({ error: 'Esse e-mail já está sendo usado.' });
        }
        registro.email = emailNormalizado;
      }

      if (chave === 'users' && req.body.role && !['user', 'admin', 'supervisor'].includes(req.body.role)) {
        return res.status(400).json({ error: 'Escolha user, admin ou supervisor.' });
      }

      await registro.save();
      const resposta = registro.toJSON();
      if (chave === 'users') {
        delete resposta.password;
        if (resposta.role === 'user') resposta.email = 'Privado';
      }
      res.json(resposta);
    } catch (error) {
      res.status(400).json({ error: 'Não foi possível editar. Confira os dados.' });
    }
  });

  // EXCLUIR registro.
  app.delete(`/api/${chave}/:id`, verificarLogin, verificarPapel(...tabela.podeAlterar), async (req, res) => {
    const registro = await tabela.model.findByPk(req.params.id);

    if (!registro) {
      return res.status(404).json({ error: 'Registro não encontrado.' });
    }

    await registro.destroy();
    res.json({ ok: true });
  });
}

// Inicia o servidor depois de conectar e criar as tabelas.
async function iniciarServidor() {
  await sequelize.authenticate();
  await sequelize.sync();

  // Cadastra alguns exemplos na primeira vez que o banco é iniciado.
  await criarMateriaisDeExemplo();

  // Cria o administrador inicial usando os dados do arquivo .env.
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const emailAdministrador = normalizarEmail(process.env.ADMIN_EMAIL);
    let administrador = await buscarUsuarioPorEmail(emailAdministrador);

    if (!administrador) {
      administrador = await User.create({
        name: 'Administrador da papelaria',
        email: emailAdministrador,
        password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
        role: 'admin'
      });
    } else if (administrador.role !== 'admin') {
      administrador.role = 'admin';
      await administrador.save();
    }
  }

  // Cria a conta supervisor usando os dados do arquivo .env.
  if (process.env.SUPERVISOR_EMAIL && process.env.SUPERVISOR_PASSWORD) {
    const emailSupervisor = normalizarEmail(process.env.SUPERVISOR_EMAIL);
    let supervisor = await buscarUsuarioPorEmail(emailSupervisor);

    if (!supervisor) {
      supervisor = await User.create({
        name: 'Supervisor da papelaria',
        email: emailSupervisor,
        password: await bcrypt.hash(process.env.SUPERVISOR_PASSWORD, 10),
        role: 'supervisor'
      });
    } else if (supervisor.role !== 'supervisor' && supervisor.role !== 'admin') {
      supervisor.role = 'supervisor';
      await supervisor.save();
    }
  }

  const porta = process.env.PORT || 3000;
  app.listen(porta, () => {
    console.log(`Site aberto em http://localhost:${porta}`);
  });
}

async function criarMateriaisDeExemplo() {
  const exemplosDeCategoria = [
    { name: 'Cadernos', description: 'Cadernos para as matérias escolares.' },
    { name: 'Escrita', description: 'Lápis, canetas e materiais para escrever.' },
    { name: 'Organização', description: 'Itens para guardar e organizar os materiais.' },
    { name: 'Arte', description: 'Materiais para desenho e pintura.' }
  ];

  const categorias = {};

  for (const categoria of exemplosDeCategoria) {
    const [registro] = await Category.findOrCreate({
      where: { name: categoria.name },
      defaults: categoria
    });
    categorias[categoria.name] = registro;
  }

  const [fornecedor] = await Supplier.findOrCreate({
    where: { name: 'Distribuidora Escolar Central' },
    defaults: {
      email: 'contato@distribuidoraescolar.com',
      phone: '(11) 3333-2222'
    }
  });

  const exemplosDeProduto = [
    { name: 'Caderno universitário 10 matérias', price: 29.90, stock: 30, description: 'Caderno de 200 folhas para o ano letivo.', categoria: 'Cadernos' },
    { name: 'Caderno de desenho', price: 14.50, stock: 25, description: 'Folhas brancas para desenhos e atividades.', categoria: 'Cadernos' },
    { name: 'Kit de lápis e borracha', price: 8.90, stock: 40, description: 'Kit básico para acompanhar as aulas.', categoria: 'Escrita' },
    { name: 'Caneta azul', price: 2.50, stock: 100, description: 'Caneta esferográfica de ponta média.', categoria: 'Escrita' },
    { name: 'Estojo escolar', price: 19.90, stock: 18, description: 'Estojo com espaço para lápis e canetas.', categoria: 'Organização' },
    { name: 'Lápis de cor 12 cores', price: 16.90, stock: 22, description: 'Caixa com 12 cores para atividades artísticas.', categoria: 'Arte' }
  ];

  for (const produto of exemplosDeProduto) {
    await Product.findOrCreate({
      where: { name: produto.name },
      defaults: {
        name: produto.name,
        price: produto.price,
        stock: produto.stock,
        description: produto.description,
        CategoryId: categorias[produto.categoria].id,
        SupplierId: fornecedor.id
      }
    });
  }
}

iniciarServidor().catch(error => {
  if (error.message.includes('password authentication failed')) {
    console.log('O Supabase recusou a senha do banco. Confira a senha e o usuário na DATABASE_URL do arquivo .env.');
    console.log('Se estiver usando o Shared Pooler, o usuário deve ser postgres.PROJECT_REF.');
    return;
  }

  console.log('Erro ao conectar ao banco:', error.message);
});
