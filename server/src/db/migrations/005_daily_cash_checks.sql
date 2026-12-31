-- liquibase formatted sql

-- changeset posyard:023-create-daily-cash-checks
-- comment: Track daily morning physical cash-in-hand verification per yard (for petty cash audit without asking for shared bank balance)
CREATE TABLE IF NOT EXISTS daily_cash_checks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  check_date DATE NOT NULL,
  expected_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  counted_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  difference DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(500) NULL,
  checked_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dcc_tenant_date (tenant_id, check_date),
  KEY idx_dcc_date (check_date),
  CONSTRAINT fk_dcc_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
