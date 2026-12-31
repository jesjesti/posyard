-- liquibase formatted sql

-- changeset posyard:022-accounting-vouchers-and-opening-balances
-- comment: Extend accounting_entries with Tally-style voucher types, ledger accounts, contra transfer mode, and create accounting_settings for opening cash/bank balances
ALTER TABLE accounting_entries
  ADD COLUMN voucher_type ENUM('PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL') NOT NULL DEFAULT 'PAYMENT' AFTER entry_type,
  ADD COLUMN to_payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER') NULL AFTER payment_mode,
  ADD COLUMN is_petty_cash TINYINT(1) NOT NULL DEFAULT 0 AFTER to_payment_mode;

UPDATE accounting_entries
  SET voucher_type = CASE WHEN entry_type = 'CREDIT' THEN 'RECEIPT' ELSE 'PAYMENT' END;

UPDATE accounting_entries
  SET is_petty_cash = 1
  WHERE payment_mode = 'CASH';

CREATE TABLE IF NOT EXISTS accounting_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  opening_cash_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  opening_bank_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_acc_settings_tenant (tenant_id),
  CONSTRAINT fk_acc_settings_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
