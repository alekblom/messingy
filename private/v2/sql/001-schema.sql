-- Messingy v2 Schema
-- Database: internetieruser_messingydb

-- Conversations (1:1 between two users)
CREATE TABLE conversations (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_a_id     INT UNSIGNED NOT NULL,
  user_b_id     INT UNSIGNED NOT NULL,
  user_a_handle VARCHAR(100) NOT NULL,
  user_b_handle VARCHAR(100) NOT NULL,
  last_message_at DATETIME DEFAULT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pair (user_a_id, user_b_id),
  INDEX idx_user_a (user_a_id, last_message_at DESC),
  INDEX idx_user_b (user_b_id, last_message_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Messages
CREATE TABLE messages (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT UNSIGNED NOT NULL,
  sender_id       INT UNSIGNED NOT NULL,
  body_encrypted  TEXT NOT NULL,
  body_hash       CHAR(64) NOT NULL,
  pvf_signature   TEXT DEFAULT NULL,
  pvf_batch_id    INT UNSIGNED DEFAULT NULL,
  pvf_merkle_proof TEXT DEFAULT NULL,
  paid_amount     DECIMAL(18,8) DEFAULT NULL,
  paid_chain      ENUM('sui','solana','ethereum','polygon','base') DEFAULT NULL,
  paid_tx_hash    VARCHAR(128) DEFAULT NULL,
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_conv_time (conversation_id, created_at),
  FOREIGN KEY (conversation_id) REFERENCES conversations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Provifier merkle batches
CREATE TABLE pvf_batches (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merkle_root CHAR(64) NOT NULL,
  leaf_count  INT UNSIGNED NOT NULL,
  tx_digest   VARCHAR(128) DEFAULT NULL,
  chain       VARCHAR(20) DEFAULT 'sui',
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- User settings (anti-spam, paid DM config)
CREATE TABLE user_settings (
  user_id               INT UNSIGNED PRIMARY KEY,
  min_balance_chain     ENUM('sui','solana','ethereum','polygon','base') DEFAULT NULL,
  min_balance_amount    DECIMAL(18,8) DEFAULT NULL,
  min_balance_token     VARCHAR(128) DEFAULT NULL,
  paid_dm_chain         ENUM('sui','solana','ethereum','polygon','base') DEFAULT NULL,
  paid_dm_amount        DECIMAL(18,8) DEFAULT NULL,
  paid_dm_wallet        VARCHAR(128) DEFAULT NULL,
  blockinity_verified   TINYINT(1) DEFAULT 0,
  wallet_address        VARCHAR(128) DEFAULT NULL,
  wallet_chain          ENUM('sui','solana','ethereum','polygon','base') DEFAULT NULL,
  updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Domain name cache (resolved .sol/.eth -> wallet address)
CREATE TABLE domain_cache (
  domain        VARCHAR(100) PRIMARY KEY,
  chain         VARCHAR(20) NOT NULL,
  address       VARCHAR(128) NOT NULL,
  resolved_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_address (address)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
