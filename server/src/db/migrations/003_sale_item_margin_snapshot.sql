-- liquibase formatted sql

-- changeset posyard:021-sale-items-margin-cost-snapshot
-- comment: Snapshot product purchase cost, margin type/value, and computed profit on every sale line item for accurate historical profit reports
ALTER TABLE sale_items
  ADD COLUMN cost_price DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER unit_price,
  ADD COLUMN margin_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT' AFTER cost_price,
  ADD COLUMN margin_value DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER margin_type,
  ADD COLUMN profit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER line_total;

-- Backfill existing sale_items using current product cost & margin as best available baseline
UPDATE sale_items si
  JOIN products p ON p.id = si.product_id
  SET
    si.cost_price = p.purchase_price,
    si.margin_type = p.margin_type,
    si.margin_value = p.margin_value,
    si.profit_amount = ROUND((si.unit_price - p.purchase_price) * si.quantity, 2)
  WHERE si.cost_price = 0 AND si.profit_amount = 0;
