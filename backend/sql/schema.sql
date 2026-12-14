-- Chicora — MariaDB schema for Phase 2 (OVH VPS). NOT USED YET.
-- Mirrors the JSON collections in backend/app/storage/json_store.py one-to-one.
CREATE DATABASE IF NOT EXISTS chicora CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE chicora;

CREATE TABLE users (
  id               CHAR(16)     PRIMARY KEY,
  email            VARCHAR(254) NOT NULL UNIQUE,
  name             VARCHAR(80)  NOT NULL,
  role             ENUM('superadmin','admin') NOT NULL DEFAULT 'admin',
  status           ENUM('active','suspended') NOT NULL DEFAULT 'active',
  password_hash    VARCHAR(255) NOT NULL,
  session_version  CHAR(8)      NOT NULL,
  created_by       CHAR(16)     NULL,
  created_at       INT UNSIGNED NOT NULL,
  last_login_at    INT UNSIGNED NULL
) ENGINE=InnoDB;

CREATE TABLE reset_tokens (
  id          CHAR(16)     PRIMARY KEY,
  user_id     CHAR(16)     NOT NULL,
  token_hash  CHAR(64)     NOT NULL UNIQUE,
  expires_at  INT UNSIGNED NOT NULL,
  used        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by  CHAR(16)     NULL,
  created_at  INT UNSIGNED NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE departments (
  id              VARCHAR(24)  PRIMARY KEY,
  `key`           VARCHAR(24)  NOT NULL UNIQUE,   -- in shop URLs: #/shop?department=<key>
  name_fr         VARCHAR(60)  NOT NULL,
  name_ar         VARCHAR(60)  NOT NULL,
  description_fr  VARCHAR(200) NULL,
  description_ar  VARCHAR(200) NULL,
  icon            VARCHAR(20)  NOT NULL,
  illustration    VARCHAR(20)  NOT NULL,
  palette         VARCHAR(20)  NOT NULL,
  new_only        BOOLEAN      NOT NULL DEFAULT FALSE,
  has_sizes       BOOLEAN      NOT NULL DEFAULT FALSE,
  has_warranty    BOOLEAN      NOT NULL DEFAULT FALSE,
  used_word       ENUM('second_hand','occasion') NOT NULL DEFAULT 'second_hand',
  position        SMALLINT     NOT NULL DEFAULT 0,
  active          BOOLEAN      NOT NULL DEFAULT TRUE,
  builtin         BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by      CHAR(16)     NULL,
  created_at      INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

CREATE TABLE categories (
  id          CHAR(16)     PRIMARY KEY,
  department  VARCHAR(24)  NOT NULL,
  `key`       VARCHAR(24)  NOT NULL,
  name_fr     VARCHAR(60)  NOT NULL,
  name_ar     VARCHAR(60)  NOT NULL,
  position    SMALLINT     NOT NULL DEFAULT 0,
  created_at  INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_cat (department, `key`),
  FOREIGN KEY (department) REFERENCES departments(`key`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE types (
  id            VARCHAR(16)  PRIMARY KEY,
  `key`         VARCHAR(16)  NOT NULL UNIQUE,   -- products.kind points here
  department    VARCHAR(24) NOT NULL,
  name_fr       VARCHAR(60)  NOT NULL,
  name_ar       VARCHAR(60)  NOT NULL,
  illustration  VARCHAR(20)  NOT NULL,          -- one of the built-in SVG drawings
  builtin       BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by    CHAR(16)     NULL,
  created_at    INT UNSIGNED NOT NULL
) ENGINE=InnoDB;

CREATE TABLE brands (
  id          CHAR(16)     PRIMARY KEY,
  name        VARCHAR(60)  NOT NULL,
  department  VARCHAR(24) NOT NULL,
  created_at  INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_brand (department, name)
) ENGINE=InnoDB;

CREATE TABLE products (
  id              CHAR(16)      PRIMARY KEY,
  name_fr         VARCHAR(120)  NOT NULL,
  name_ar         VARCHAR(120)  NOT NULL,
  description_fr  TEXT,
  description_ar  TEXT,
  brand           VARCHAR(60),
  price           DECIMAL(10,3) NOT NULL,
  old_price       DECIMAL(10,3) NULL,
  `condition`     ENUM('new','used') NOT NULL,
  grade           ENUM('like_new','very_good','good') NULL,
  department      VARCHAR(24) NOT NULL DEFAULT 'fashion',
  category        VARCHAR(20)   NOT NULL,  -- fashion: women/men/kids · appliances: kitchen/laundry/climate/small · accessories: women/men/kids/unisex
  kind            VARCHAR(16)   NOT NULL,  -- types.key
  palette         VARCHAR(20)   NOT NULL DEFAULT 'rose',
  sizes           JSON          NOT NULL,
  stock           INT UNSIGNED  NOT NULL DEFAULT 0,
  warranty_months TINYINT UNSIGNED NULL,
  image_url       VARCHAR(500)  NULL,      -- main photo (= images[0])
  images          JSON          NOT NULL,  -- all photos, main first (max 8)
  active          BOOLEAN       NOT NULL DEFAULT TRUE,
  created_by      CHAR(16)      NULL,
  created_at      INT UNSIGNED  NOT NULL,
  updated_at      INT UNSIGNED  NULL,
  INDEX idx_catalog (active, department, `condition`, category)
) ENGINE=InnoDB;

CREATE TABLE orders (
  id          CHAR(16)      PRIMARY KEY,
  number      VARCHAR(16)   NOT NULL UNIQUE,   -- CH-YYMMDD-XXXX
  customer    JSON          NOT NULL,
  items       JSON          NOT NULL,
  total       DECIMAL(10,3) NOT NULL,
  payment     VARCHAR(30)   NOT NULL DEFAULT 'cash_on_delivery',
  status      ENUM('pending','confirmed','preparing','handed_over','tracking_available','in_delivery',
                   'delivered','cancelled') NOT NULL DEFAULT 'pending',
  history     JSON          NOT NULL,          -- [{status, at, by}] every change, who and when
  customer_note VARCHAR(300) NOT NULL DEFAULT '',
  carrier     VARCHAR(60)   NOT NULL DEFAULT '',
  tracking_number VARCHAR(60) NOT NULL DEFAULT '',
  internal_note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at  INT UNSIGNED  NOT NULL,
  updated_at  INT UNSIGNED  NULL,
  INDEX idx_status (status, created_at)
) ENGINE=InnoDB;
