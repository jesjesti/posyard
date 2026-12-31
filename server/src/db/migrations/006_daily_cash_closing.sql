-- liquibase formatted sql

-- changeset posyard:024-daily-cash-checks-closing-fields
-- comment: Extend daily_cash_checks to record end-of-day closing cash verification alongside morning opening count
ALTER TABLE daily_cash_checks
  ADD COLUMN is_closed TINYINT(1) NOT NULL DEFAULT 0 AFTER notes,
  ADD COLUMN closing_expected_cash DECIMAL(14,2) NULL AFTER is_closed,
  ADD COLUMN closing_counted_cash DECIMAL(14,2) NULL AFTER closing_expected_cash,
  ADD COLUMN closing_difference DECIMAL(14,2) NULL AFTER closing_counted_cash,
  ADD COLUMN closing_notes VARCHAR(500) NULL AFTER closing_difference,
  ADD COLUMN closed_by BIGINT UNSIGNED NULL AFTER closing_notes,
  ADD COLUMN closed_at DATETIME NULL AFTER closed_by;
