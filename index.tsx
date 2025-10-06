import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';

// 1. Configuração do cliente Supabase
const supabaseUrl = 'https://mswdzkceyqthjwhdbyht.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1zd2R6a2NleXF0aGp3aGRieWh0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk3NDA1ODUsImV4cCI6MjA3NTMxNjU4NX0.WmEG-uxMiCN87jm2Z03IoZxnHv8cX3bJLEw1V5xkhu8';
const supabase = createClient(supabaseUrl, supabaseKey);

// Interfaces para a nova estrutura de dados
interface Product {
  id: number;
  sku: string;
  location: string;
  description: string;
  brand: string;
  order: string;
  expiry_date: string;
  received_date: string;
  invoice: string;
  project: string;
  consultant: string;
  observation: string;
}

interface ProductBalance extends Product {
  balance: number;
}

interface Transaction {
    id: number;
    created_at: string;
    type: 'entrada' | 'saida';
    quantity: number;
    observation: string;
}

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const [view, setView] = useState<'list' | 'add'>('list');
  const [products, setProducts] = useState<ProductBalance[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<ProductBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentDateTime, setCurrentDateTime] = useState(new Date());

  // Estados para modais
  const [editingProduct, setEditingProduct] = useState<ProductBalance | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  const [transactingProduct, setTransactingProduct] = useState<ProductBalance | null>(null);
  const [newTransaction, setNewTransaction] = useState({ type: 'saida' as 'saida' | 'entrada', quantity: 1, observation: '' });
  const [historyProduct, setHistoryProduct] = useState<ProductBalance | null>(null);
  const [transactionHistory, setTransactionHistory] = useState<Transaction[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);


  const [filters, setFilters] = useState({ sku: '', brand: '', consultant: '', location: '' });

  const initialNewProductState = {
    sku: '', location: '', description: '', brand: '', order: '',
    expiry_date: '', received_date: '', invoice: '', project: '',
    consultant: '', observation: '', initial_stock: 0
  };
  const [newProduct, setNewProduct] = useState(initialNewProductState);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (email === 'terceiro.wander.storch@cmpcrs.com.br' && password === '789512') {
      setIsAuthenticated(true);
      setError('');
    } else {
      setError('Login ou senha inválidos.');
    }
  };

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('product_balances')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching products:', error);
      alert(`Não foi possível carregar os dados: ${error.message}`);
    } else {
      setProducts(data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
        setCurrentDateTime(new Date());
    }, 60 * 1000); // Update every minute
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if(isAuthenticated) {
        fetchProducts();
    }
  }, [isAuthenticated, fetchProducts]);

  useEffect(() => {
    let filtered = products.filter(p =>
      (p.sku || '').toLowerCase().includes(filters.sku.toLowerCase()) &&
      (p.brand || '').toLowerCase().includes(filters.brand.toLowerCase()) &&
      (p.consultant || '').toLowerCase().includes(filters.consultant.toLowerCase()) &&
      (p.location || '').toLowerCase().includes(filters.location.toLowerCase())
    );
    setFilteredProducts(filtered);
  }, [filters, products]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setNewProduct(prev => ({ ...prev, [name]: name === 'initial_stock' ? parseInt(value) || 0 : value }));
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const clearFilters = () => setFilters({ sku: '', brand: '', consultant: '', location: '' });

  const handleSubmitNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProduct.sku || !newProduct.description) {
      alert('SKU e Descrição são obrigatórios.');
      return;
    }

    setIsSubmitting(true);

    const { initial_stock, ...productData } = newProduct;

    const { data: insertedProduct, error: productError } = await supabase
      .from('products')
      .insert(productData)
      .select()
      .single();

    if (productError) {
      alert(`Erro ao criar produto: ${productError.message}`);
      setIsSubmitting(false);
      return;
    }

    if (initial_stock > 0) {
      const { error: transactionError } = await supabase.from('transactions').insert({
        product_id: insertedProduct.id,
        type: 'entrada',
        quantity: initial_stock,
        observation: 'Estoque inicial'
      });
      if (transactionError) {
        alert(`Produto criado, mas houve um erro ao registrar o estoque inicial: ${transactionError.message}`);
      }
    }

    setNewProduct(initialNewProductState);
    await fetchProducts();
    setView('list'); // Retorna para a tela de listagem
    setIsSubmitting(false);
  };

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingProductId) return;
    const { error } = await supabase.from('products').delete().match({ id: deletingProductId });

    setDeletingProductId(null);
    if (error) {
      alert(`Erro ao excluir: ${error.message}`);
    } else {
      await fetchProducts();
    }
  }, [deletingProductId, fetchProducts]);
  
  const handleUpdateProduct = useCallback(async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingProduct) return;
      
      setIsSubmitting(true);
      const { balance, ...productData } = editingProduct;
      
      const { error } = await supabase
          .from('products')
          .update(productData)
          .eq('id', productData.id);
          
      if (error) {
          alert(`Erro ao atualizar: ${error.message}`);
      } else {
          setEditingProduct(null);
          await fetchProducts();
      }
      setIsSubmitting(false);
  }, [editingProduct, fetchProducts]);

  const handleSaveTransaction = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!transactingProduct || newTransaction.quantity <= 0) {
          alert("Quantidade inválida.");
          return;
      }
      setIsSubmitting(true);
      
      const { error } = await supabase.from('transactions').insert({
          product_id: transactingProduct.id,
          type: newTransaction.type,
          quantity: newTransaction.quantity,
          observation: newTransaction.observation
      });
      
      if (error) {
          alert(`Erro ao salvar lançamento: ${error.message}`);
      } else {
          setTransactingProduct(null);
          setNewTransaction({ type: 'saida', quantity: 1, observation: '' });
          await fetchProducts();
      }
      setIsSubmitting(false);
  };
  
  const handleExportToExcel = () => {
    const worksheet = XLSX.utils.json_to_sheet(filteredProducts);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Estoque');
    XLSX.writeFile(workbook, 'Relatorio_Estoque_Engenharia.xlsx');
  };

    const handleViewHistory = useCallback(async (product: ProductBalance) => {
        setHistoryProduct(product);
        setHistoryLoading(true);
        const { data, error } = await supabase
            .from('transactions')
            .select('*')
            .eq('product_id', product.id)
            .order('created_at', { ascending: false });
        
        if (error) {
            alert(`Erro ao carregar histórico: ${error.message}`);
            setTransactionHistory([]);
        } else {
            setTransactionHistory(data || []);
        }
        setHistoryLoading(false);
    }, []);

  const renderEditModal = () => {
    if (!editingProduct) return null;
    return (
      <div className="modal-backdrop">
        <div className="modal-content">
          <header className="modal-header">
            <h2>Editar Produto: {editingProduct.sku}</h2>
            <button onClick={() => setEditingProduct(null)} className="close-btn">&times;</button>
          </header>
          <form onSubmit={handleUpdateProduct}>
            <main className="modal-body">
               <div className="form-grid">
                  <div className="form-group"><label>CODSAP / SKU</label><input type="text" value={editingProduct.sku} onChange={(e) => setEditingProduct({...editingProduct, sku: e.target.value})} required /></div>
                  <div className="form-group"><label>Localização</label><input type="text" value={editingProduct.location} onChange={(e) => setEditingProduct({...editingProduct, location: e.target.value})} /></div>
                  <div className="form-group" style={{ gridColumn: 'span 2' }}><label>Descrição Material</label><textarea value={editingProduct.description} onChange={(e) => setEditingProduct({...editingProduct, description: e.target.value})} required /></div>
                  <div className="form-group"><label>Marca / Fornecedor</label><input type="text" value={editingProduct.brand} onChange={(e) => setEditingProduct({...editingProduct, brand: e.target.value})} /></div>
                  <div className="form-group"><label>Pedido</label><input type="text" value={editingProduct.order} onChange={(e) => setEditingProduct({...editingProduct, order: e.target.value})} /></div>
                  <div className="form-group"><label>Validade</label><input type="date" value={editingProduct.expiry_date} onChange={(e) => setEditingProduct({...editingProduct, expiry_date: e.target.value})} /></div>
                  <div className="form-group"><label>Data Recebimento</label><input type="date" value={editingProduct.received_date} onChange={(e) => setEditingProduct({...editingProduct, received_date: e.target.value})} /></div>
                  <div className="form-group"><label>Anexo NF</label><input type="text" value={editingProduct.invoice} onChange={(e) => setEditingProduct({...editingProduct, invoice: e.target.value})} /></div>
                  <div className="form-group"><label>Projeto PEP</label><input type="text" value={editingProduct.project} onChange={(e) => setEditingProduct({...editingProduct, project: e.target.value})} /></div>
                  <div className="form-group"><label>Consultor</label><input type="text" value={editingProduct.consultant} onChange={(e) => setEditingProduct({...editingProduct, consultant: e.target.value})} /></div>
                  <div className="form-group" style={{ gridColumn: 'span 3' }}><label>Observação</label><textarea value={editingProduct.observation} onChange={(e) => setEditingProduct({...editingProduct, observation: e.target.value})} /></div>
               </div>
            </main>
            <footer className="modal-footer">
              <button type="button" onClick={() => setEditingProduct(null)} className="cancel-btn">Cancelar</button>
              <button type="submit" className="submit-btn" disabled={isSubmitting}>
                {isSubmitting ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </footer>
          </form>
        </div>
      </div>
    );
  };

  const renderDeleteModal = () => {
    if (!deletingProductId) return null;
    return (
      <div className="modal-backdrop">
        <div className="modal-content modal-confirm-delete">
          <p>Tem certeza de que deseja excluir este produto e todo o seu histórico?</p>
          <footer className="modal-footer">
            <button onClick={() => setDeletingProductId(null)} className="cancel-btn">NÃO</button>
            <button onClick={handleDeleteConfirm} className="submit-btn delete-confirm-btn">SIM</button>
          </footer>
        </div>
      </div>
    );
  };

  const renderTransactionModal = () => {
      if (!transactingProduct) return null;
      return (
          <div className="modal-backdrop">
              <div className="modal-content modal-transaction">
                  <header className="modal-header">
                      <h2>Novo Lançamento: {transactingProduct.sku} (Saldo: {transactingProduct.balance})</h2>
                      <button onClick={() => setTransactingProduct(null)} className="close-btn">&times;</button>
                  </header>
                  <form onSubmit={handleSaveTransaction}>
                      <main className="modal-body">
                          <div className="transaction-type-group">
                              <label>
                                  <input type="radio" name="type" value="entrada" checked={newTransaction.type === 'entrada'} onChange={(e) => setNewTransaction({...newTransaction, type: e.target.value as 'entrada' | 'saida'})} />
                                  Entrada
                              </label>
                              <label>
                                  <input type="radio" name="type" value="saida" checked={newTransaction.type === 'saida'} onChange={(e) => setNewTransaction({...newTransaction, type: e.target.value as 'entrada' | 'saida'})} />
                                  Saída
                              </label>
                          </div>
                          <div className="form-group">
                              <label>Quantidade</label>
                              <input type="number" min="1" value={newTransaction.quantity} onChange={(e) => setNewTransaction({...newTransaction, quantity: parseInt(e.target.value) || 1})} required />
                          </div>
                          <div className="form-group">
                              <label>Observação (Opcional)</label>
                              <textarea value={newTransaction.observation} onChange={(e) => setNewTransaction({...newTransaction, observation: e.target.value})} />
                          </div>
                      </main>
                      <footer className="modal-footer">
                          <button type="button" onClick={() => setTransactingProduct(null)} className="cancel-btn">Cancelar</button>
                          <button type="submit" className="submit-btn" disabled={isSubmitting}>
                              {isSubmitting ? 'Salvando...' : 'Salvar Lançamento'}
                          </button>
                      </footer>
                  </form>
              </div>
          </div>
      );
  };

    const renderHistoryModal = () => {
        if (!historyProduct) return null;
        return (
            <div className="modal-backdrop">
                <div className="modal-content modal-history">
                    <header className="modal-header">
                        <h2>Histórico: {historyProduct.sku} | Saldo: {historyProduct.balance}</h2>
                        <button onClick={() => setHistoryProduct(null)} className="close-btn">&times;</button>
                    </header>
                    <main className="modal-body">
                        <div className="table-container">
                            <table className="history-table">
                                <thead>
                                    <tr>
                                        <th>Data</th>
                                        <th>Tipo</th>
                                        <th>Quantidade</th>
                                        <th>Observação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {historyLoading ? (
                                        <tr><td colSpan={4}>Carregando histórico...</td></tr>
                                    ) : transactionHistory.length > 0 ? (
                                        transactionHistory.map(tx => (
                                            <tr key={tx.id}>
                                                <td>{new Date(tx.created_at).toLocaleString()}</td>
                                                <td className={`transaction-type-${tx.type}`}>{tx.type.toUpperCase()}</td>
                                                <td>{tx.quantity}</td>
                                                <td>{tx.observation}</td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr><td colSpan={4}>Nenhuma movimentação registrada.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </main>
                    <footer className="modal-footer">
                        <button type="button" onClick={() => setHistoryProduct(null)} className="cancel-btn">Fechar</button>
                    </footer>
                </div>
            </div>
        );
    };

  if (!isAuthenticated) {
    return (
      <div className="login-container">
        <form className="login-form" onSubmit={handleLogin}>
          <svg className="login-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21.58,16.09l-1.09-7.66C20.21,6.46,18.52,5,16.53,5H7.47C5.48,5,3.79,6.46,3.51,8.43L2.42,16.09C2.15,18.08,3.69,19.79,5.68,19.79H18.32C20.31,19.79,21.85,18.08,21.58,16.09zM12,17c-1.66,0-3-1.34-3-3s1.34-3,3-3,3,1.34,3,3-1.34,3-3,3z M15,4H9V2h6V4z" />
          </svg>
          <h2>Bem Vindo ao Controle de Estoque Engenharia</h2>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="password">Senha</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="error-message">{error}</p>}
          <button type="submit" className="submit-btn" style={{ width: '100%' }}>Entrar</button>
        </form>
      </div>
    );
  }

  if (view === 'add') {
    return (
      <div className="app-container">
        <header className="app-header">
            <h1>Adicionar Novo Produto</h1>
            <div className="datetime-display">
                {currentDateTime.toLocaleString('pt-BR', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                })}
            </div>
        </header>
        <main className="app-content">
          <div className="form-card">
            <form onSubmit={handleSubmitNewProduct}>
              <div className="form-grid">
                <div className="form-group"><label>CODSAP / SKU</label><input type="text" name="sku" value={newProduct.sku} onChange={handleInputChange} required /></div>
                <div className="form-group"><label>Localização</label><input type="text" name="location" value={newProduct.location} onChange={handleInputChange} /></div>
                <div className="form-group" style={{ gridColumn: 'span 2' }}><label>Descrição Material</label><textarea name="description" value={newProduct.description} onChange={handleInputChange} required /></div>
                <div className="form-group"><label>Marca / Fornecedor</label><input type="text" name="brand" value={newProduct.brand} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Pedido</label><input type="text" name="order" value={newProduct.order} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Validade</label><input type="date" name="expiry_date" value={newProduct.expiry_date} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Data Recebimento</label><input type="date" name="received_date" value={newProduct.received_date} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Anexo NF</label><input type="text" name="invoice" value={newProduct.invoice} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Projeto PEP</label><input type="text" name="project" value={newProduct.project} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Consultor</label><input type="text" name="consultant" value={newProduct.consultant} onChange={handleInputChange} /></div>
                <div className="form-group"><label>Estoque Inicial</label><input type="number" name="initial_stock" min="0" value={newProduct.initial_stock} onChange={handleInputChange} /></div>
                <div className="form-group" style={{ gridColumn: 'span 4' }}><label>Observação</label><textarea name="observation" value={newProduct.observation} onChange={handleInputChange} /></div>
              </div>
              <div className="form-actions">
                  <button type="button" onClick={() => setView('list')} className="cancel-btn">Cancelar e Voltar</button>
                  <button type="submit" className="submit-btn" disabled={isSubmitting}>{isSubmitting ? 'Salvando...' : 'Salvar Produto'}</button>
              </div>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-container">
        {renderEditModal()}
        {renderDeleteModal()}
        {renderTransactionModal()}
        {renderHistoryModal()}
        <header className="app-header">
            <h1>Sistema de Controle de Estoque</h1>
            <div className="datetime-display">
                {currentDateTime.toLocaleString('pt-BR', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                })}
            </div>
        </header>
        <main className="app-content">
            <div className="view-header">
              <h2>Lista de Produtos</h2>
              <div className="view-header-actions">
                <button onClick={handleExportToExcel} className="export-btn">Exportar para Excel</button>
                <button onClick={() => setView('add')} className="submit-btn">+ Adicionar Produto</button>
              </div>
            </div>
            <div className="filter-card">
              <h2>Filtrar Itens</h2>
              <div className="filter-grid">
                <div className="form-group"><label>COD SAP / SKU</label><input type="text" name="sku" value={filters.sku} onChange={handleFilterChange} /></div>
                <div className="form-group"><label>Marca</label><input type="text" name="brand" value={filters.brand} onChange={handleFilterChange} /></div>
                <div className="form-group"><label>Consultor</label><input type="text" name="consultant" value={filters.consultant} onChange={handleFilterChange} /></div>
                <div className="form-group"><label>Localização</label><input type="text" name="location" value={filters.location} onChange={handleFilterChange} /></div>
                <div className="form-group"><button type="button" onClick={clearFilters} className="cancel-btn" style={{width: '100%', height: '100%'}}>Limpar</button></div>
              </div>
            </div>
            <div className="table-container">
                <table className="inventory-table">
                    <thead>
                        <tr>
                            <th>Ações</th>
                            <th>SKU</th>
                            <th>Descrição</th>
                            <th>Localização</th>
                            <th>Projeto PEP</th>
                            <th>Consultor</th>
                            <th>Saldo</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                          <tr><td colSpan={7}>Carregando...</td></tr>
                        ) : filteredProducts.map((p) => (
                              <tr key={p.id}>
                                  <td className="action-cell">
                                    <button onClick={() => setTransactingProduct(p)} className="transaction-btn">+ Lançamento</button>
                                    <button onClick={() => handleViewHistory(p)} className="history-btn">Histórico</button>
                                    <button onClick={() => setEditingProduct(p)} className="edit-btn">Editar</button>
                                    <button onClick={() => setDeletingProductId(p.id)} className="delete-btn">Excluir</button>
                                  </td>
                                  <td>{p.sku}</td>
                                  <td>{p.description}</td>
                                  <td>{p.location}</td>
                                  <td>{p.project}</td>
                                  <td>{p.consultant}</td>
                                  <td>{p.balance}</td>
                              </tr>
                          ))}
                    </tbody>
                </table>
            </div>
        </main>
    </div>
  );
};

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);