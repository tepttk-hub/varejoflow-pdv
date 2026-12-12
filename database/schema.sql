-- ============================================================================
-- VarejoFlow ERP — Modelagem Relacional SQL Completa
-- Cobre Multi-filial, PDV NFC-e, Gourmet, Produção (BOM/OP), Fiscal, DRE e Bridge
-- ============================================================================

CREATE TABLE filiais (
    id          SERIAL PRIMARY KEY,
    codigo      VARCHAR(20) NOT NULL UNIQUE,
    nome        VARCHAR(100) NOT NULL,
    cidade      VARCHAR(80) NOT NULL,
    uf          CHAR(2) NOT NULL
);

CREATE TABLE produtos (
    id              SERIAL PRIMARY KEY,
    sku             VARCHAR(32) NOT NULL UNIQUE,
    nome            VARCHAR(120) NOT NULL,
    categoria       VARCHAR(60) NOT NULL,
    tipo            VARCHAR(20) NOT NULL CHECK (tipo IN ('revenda', 'fabricado', 'insumo')),
    preco_custo     NUMERIC(10, 2) NOT NULL CHECK (preco_custo >= 0),
    preco_venda     NUMERIC(10, 2) NOT NULL CHECK (preco_venda >= 0),
    estoque_minimo  INTEGER NOT NULL DEFAULT 5,
    -- Dados fiscais (Saneamento Fiscal)
    ncm             CHAR(8),
    cfop            CHAR(4),
    csosn           CHAR(3),
    aliquota_icms   NUMERIC(5, 2) DEFAULT 0
);

CREATE TABLE estoque_filial (
    produto_id  INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    filial_id   INTEGER NOT NULL REFERENCES filiais(id) ON DELETE CASCADE,
    quantidade  INTEGER NOT NULL DEFAULT 0 CHECK (quantidade >= 0),
    PRIMARY KEY (produto_id, filial_id)
);

CREATE TABLE fichas_tecnicas (
    produto_final_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    insumo_id        INTEGER NOT NULL REFERENCES produtos(id),
    qtd_necessaria   NUMERIC(10, 3) NOT NULL CHECK (qtd_necessaria > 0),
    PRIMARY KEY (produto_final_id, insumo_id)
);

CREATE TABLE ordens_producao (
    id              SERIAL PRIMARY KEY,
    codigo_op       VARCHAR(20) NOT NULL UNIQUE,
    produto_id      INTEGER NOT NULL REFERENCES produtos(id),
    filial_id       INTEGER NOT NULL REFERENCES filiais(id),
    quantidade      INTEGER NOT NULL CHECK (quantidade > 0),
    custo_unitario  NUMERIC(10, 2) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'CONCLUIDA',
    criado_em       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vendas (
    id               SERIAL PRIMARY KEY,
    codigo_cupom     VARCHAR(24) NOT NULL UNIQUE,
    chave_nfce       CHAR(44) NOT NULL UNIQUE,
    origem           VARCHAR(40) NOT NULL, -- PDV Balcão, Gourmet Mesa, iFood
    filial_id        INTEGER NOT NULL REFERENCES filiais(id),
    forma_pagamento  VARCHAR(20) NOT NULL CHECK (forma_pagamento IN ('Pix', 'Crédito', 'Débito', 'Dinheiro')),
    subtotal         NUMERIC(10, 2) NOT NULL,
    desconto_pct     NUMERIC(5, 2) NOT NULL DEFAULT 0,
    total            NUMERIC(10, 2) NOT NULL,
    custo_total      NUMERIC(10, 2) NOT NULL,
    sincronizado_erp BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE itens_venda (
    id              SERIAL PRIMARY KEY,
    venda_id        INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
    produto_id      INTEGER REFERENCES produtos(id),
    quantidade      INTEGER NOT NULL CHECK (quantidade > 0),
    preco_unitario  NUMERIC(10, 2) NOT NULL,
    custo_unitario  NUMERIC(10, 2) NOT NULL
);

CREATE TABLE titulos_financeiros (
    id          SERIAL PRIMARY KEY,
    descricao   VARCHAR(150) NOT NULL,
    tipo        VARCHAR(10) NOT NULL CHECK (tipo IN ('pagar', 'receber')),
    valor       NUMERIC(10, 2) NOT NULL CHECK (valor > 0),
    vencimento  DATE NOT NULL,
    status      VARCHAR(15) NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'pago'))
);

CREATE TABLE fila_bridge (
    id              SERIAL PRIMARY KEY,
    tipo_evento     VARCHAR(20) NOT NULL CHECK (tipo_evento IN ('VENDA', 'TRANSFERENCIA', 'PRODUCAO')),
    referencia_id   VARCHAR(32) NOT NULL,
    filial_id       INTEGER NOT NULL REFERENCES filiais(id),
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'SINCRONIZADO', 'ERRO')),
    registrado_em   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sincronizado_em TIMESTAMP
);

-- ============================================================================
-- Consultas Gerenciais (DRE, Auditoria Fiscal e Estoque Multi-Filial)
-- ============================================================================

-- 1. DRE Simplificado (Receita Líquida, CMV e Lucro Bruto)
SELECT
    SUM(subtotal) AS receita_bruta,
    SUM(subtotal - total) AS descontos,
    SUM(total) AS receita_liquida,
    SUM(custo_total) AS cmv,
    SUM(total - custo_total) AS lucro_bruto
FROM vendas;

-- 2. Auditoria de Saneamento Fiscal (NCM, CFOP ou CSOSN inválidos)
SELECT sku, nome, ncm, cfop, csosn
FROM produtos
WHERE LENGTH(COALESCE(ncm, '')) <> 8
   OR cfop NOT IN ('5101', '5102', '5405')
   OR csosn NOT IN ('102', '400', '500');

-- 3. Consulta Cruzada de Estoque entre Filiais
SELECT
    p.sku,
    p.nome,
    f.nome AS filial,
    ef.quantidade,
    p.estoque_minimo
FROM estoque_filial ef
INNER JOIN produtos p ON p.id = ef.produto_id
INNER JOIN filiais f ON f.id = ef.filial_id
WHERE ef.quantidade <= p.estoque_minimo
ORDER BY f.nome, ef.quantidade ASC;
