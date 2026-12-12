-- ============================================================================
-- VarejoFlow PDV — Modelagem Relacional SQL (PostgreSQL / SQL Server / MySQL)
-- Estrutura de retaguarda ERP, Frente de Caixa (PDV) e Fila Bridge Offline
-- ============================================================================

CREATE TABLE produtos (
    id              SERIAL PRIMARY KEY,
    sku             VARCHAR(32) NOT NULL UNIQUE,
    nome            VARCHAR(120) NOT NULL,
    categoria       VARCHAR(60) NOT NULL,
    preco_custo     NUMERIC(10, 2) NOT NULL CHECK (preco_custo > 0),
    preco_venda     NUMERIC(10, 2) NOT NULL CHECK (preco_venda > 0),
    estoque_atual   INTEGER NOT NULL DEFAULT 0 CHECK (estoque_atual >= 0),
    estoque_minimo  INTEGER NOT NULL DEFAULT 5 CHECK (estoque_minimo >= 0),
    atualizado_em   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vendas (
    id                SERIAL PRIMARY KEY,
    codigo_cupom      VARCHAR(20) NOT NULL UNIQUE,
    criado_em         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forma_pagamento   VARCHAR(20) NOT NULL CHECK (forma_pagamento IN ('Pix', 'Crédito', 'Débito', 'Dinheiro')),
    desconto_pct      NUMERIC(5, 2) NOT NULL DEFAULT 0,
    subtotal          NUMERIC(10, 2) NOT NULL,
    total             NUMERIC(10, 2) NOT NULL,
    custo_total       NUMERIC(10, 2) NOT NULL,
    sincronizado_erp  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE itens_venda (
    id              SERIAL PRIMARY KEY,
    venda_id        INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
    produto_id      INTEGER NOT NULL REFERENCES produtos(id),
    quantidade      INTEGER NOT NULL CHECK (quantidade > 0),
    preco_unitario  NUMERIC(10, 2) NOT NULL,
    custo_unitario  NUMERIC(10, 2) NOT NULL
);

CREATE TABLE fila_sincronizacao_bridge (
    id              SERIAL PRIMARY KEY,
    venda_id        INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'SINCRONIZADO', 'ERRO')),
    tentativas      INTEGER NOT NULL DEFAULT 0,
    registrado_em   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sincronizado_em TIMESTAMP
);

-- ============================================================================
-- Consultas Gerenciais (Painel Gestor)
-- ============================================================================

-- 1. Faturamento, lucro bruto e margem média do dia
SELECT
    COUNT(*) AS total_vendas,
    SUM(total) AS faturamento_total,
    SUM(total - custo_total) AS lucro_bruto,
    ROUND((SUM(total - custo_total) / NULLIF(SUM(total), 0)) * 100, 2) AS margem_media_pct
FROM vendas;

-- 2. Produtos com estoque crítico (prevenção de ruptura)
SELECT sku, nome, estoque_atual, estoque_minimo
FROM produtos
WHERE estoque_atual <= estoque_minimo
ORDER BY estoque_atual ASC;

-- 3. Top 5 produtos mais vendidos (JOIN entre itens_venda e produtos)
SELECT
    p.sku,
    p.nome,
    SUM(iv.quantidade) AS unidades_vendidas,
    SUM(iv.quantidade * iv.preco_unitario) AS receita_gerada
FROM itens_venda iv
INNER JOIN produtos p ON p.id = iv.produto_id
GROUP BY p.sku, p.nome
ORDER BY receita_gerada DESC
LIMIT 5;
