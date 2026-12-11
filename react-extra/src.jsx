import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Este componente mostra a lista de materiais escolares.
function App() {
  // useState guarda valores que podem mudar na tela.
  const [produtos, setProdutos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  // useEffect executa esta busca quando a página abre.
  useEffect(() => {
    fetch('/api/products')
      .then(resposta => {
        if (!resposta.ok) {
          throw new Error('Faça login na papelaria e atualize esta página.');
        }
        return resposta.json();
      })
      .then(listaDeProdutos => {
        setProdutos(listaDeProdutos);
      })
      .catch(() => {
        setErro('Não foi possível carregar os materiais. Faça login primeiro.');
      })
      .finally(() => {
        setCarregando(false);
      });
  }, []);

  // Enquanto espera o servidor, mostra uma mensagem.
  if (carregando) {
    return <main className="container uk-container"><p>Carregando materiais escolares...</p></main>;
  }

  // Se a busca falhar, mostra o erro.
  if (erro) {
    return <main className="container uk-container"><p>{erro}</p></main>;
  }

  // Quando a busca termina, mostra os produtos.
  return (
    <main className="container uk-container">
      <a href="http://localhost:3000" className="uk-button uk-button-text">Voltar à papelaria</a>
      <p className="etiqueta">PAPELARIA ESCOLAR</p>
      <h1 className="uk-heading-small">Materiais escolares</h1>
      <p className="uk-text-muted">Confira os materiais disponíveis para o ano letivo.</p>

      {produtos.length === 0 && <p>Nenhum material cadastrado.</p>}

      <div className="product-list">
        {produtos.map(produto => (
          <article className="product-card uk-card uk-card-default uk-card-body" key={produto.id}>
            <h2 className="uk-card-title">{produto.name}</h2>
            <p>{produto.description || 'Sem descrição.'}</p>
            <p>Preço: R$ {Number(produto.price).toFixed(2)}</p>
            <p>Estoque: {produto.stock}</p>
          </article>
        ))}
      </div>
    </main>
  );
}

// Coloca o componente App dentro da div com id "root" do index.html.
createRoot(document.getElementById('root')).render(<App />);
