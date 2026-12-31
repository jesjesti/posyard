-- liquibase formatted sql

-- changeset posyard:010-users-username-soft-delete-headoffice
-- comment: Add username login, soft delete columns, nullable email, and rename Headquarters to Head Office
ALTER TABLE users
  MODIFY COLUMN email VARCHAR(190) NULL,
  ADD COLUMN username VARCHAR(80) NULL AFTER name,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

UPDATE users
  SET username = CASE
    WHEN email IS NOT NULL AND LOCATE('@', email) > 1 THEN CONCAT(LOWER(SUBSTRING_INDEX(email, '@', 1)))
    ELSE CONCAT('user', id)
  END
  WHERE username IS NULL OR username = '';

-- Handle any duplicate generated usernames safely by appending id
UPDATE users u
  JOIN (
    SELECT username, MIN(id) AS keep_id
    FROM users
    GROUP BY username
    HAVING COUNT(*) > 1
  ) dup ON dup.username = u.username AND u.id <> dup.keep_id
  SET u.username = CONCAT(u.username, '_', u.id);

ALTER TABLE users
  MODIFY COLUMN username VARCHAR(80) NOT NULL,
  ADD UNIQUE KEY uq_users_username (username);

UPDATE users
  SET business_name = 'PosYard Head Office'
  WHERE business_name = 'PosYard Headquarters' OR is_super_admin = 1 AND business_name LIKE '%Headquarter%';

-- changeset posyard:011-vendors-shared-soft-delete
-- comment: Make vendors common across all yards and add soft delete columns
ALTER TABLE vendors
  MODIFY COLUMN tenant_id BIGINT UNSIGNED NULL,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- changeset posyard:012-products-shared-margin-type-soft-delete
-- comment: Make products common across yards, add fixed/percent margin type, default unit Foot, and soft delete
ALTER TABLE products
  MODIFY COLUMN tenant_id BIGINT UNSIGNED NULL,
  MODIFY COLUMN unit VARCHAR(40) NOT NULL DEFAULT 'Foot',
  ADD COLUMN margin_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT' AFTER purchase_price,
  ADD COLUMN margin_value DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER margin_type,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

UPDATE products SET margin_value = margin_percent WHERE margin_value = 0;

-- changeset posyard:013-create-product-stocks
-- comment: Track product stock quantities per yard/tenant for shared products
CREATE TABLE IF NOT EXISTS product_stocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id BIGINT UNSIGNED NOT NULL,
  tenant_id BIGINT UNSIGNED NOT NULL,
  stock_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  low_stock_threshold DECIMAL(14,3) NOT NULL DEFAULT 10.000,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_product_tenant_stock (product_id, tenant_id),
  KEY idx_ps_tenant (tenant_id),
  CONSTRAINT fk_ps_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
SELECT p.id, p.tenant_id, p.stock_qty, p.low_stock_threshold
FROM products p
INNER JOIN users u ON u.id = p.tenant_id
WHERE p.tenant_id IS NOT NULL AND u.is_super_admin = 0;

-- changeset posyard:014-customers-shared-soft-delete
-- comment: Make customers common across all yards and add soft delete columns
ALTER TABLE customers
  MODIFY COLUMN tenant_id BIGINT UNSIGNED NULL,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- changeset posyard:015-create-transport-vehicles
-- comment: Create shared transport_vehicles and vehicle_payments tables for yard-linked drivers and freight payouts
CREATE TABLE IF NOT EXISTS transport_vehicles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  vehicle_number VARCHAR(60) NOT NULL,
  vehicle_type VARCHAR(80) NOT NULL DEFAULT 'Tipper',
  driver_name VARCHAR(150) NULL,
  driver_phone VARCHAR(40) NULL,
  owner_name VARCHAR(150) NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tv_number (vehicle_number),
  KEY idx_tv_deleted (is_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicle_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  payment_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER') NOT NULL DEFAULT 'CASH',
  reference_no VARCHAR(120) NULL,
  notes TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_veh_pay_vehicle (vehicle_id),
  KEY idx_veh_pay_tenant (tenant_id),
  KEY idx_veh_pay_date (payment_date),
  CONSTRAINT fk_veh_pay_vehicle FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles (id) ON DELETE RESTRICT,
  CONSTRAINT fk_veh_pay_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:016-vendor-payments-writeoff-head-office-soft-delete
-- comment: Support consolidated Head Office vendor payouts (tenant_id NULL), write-off discounts, and soft delete
ALTER TABLE vendor_payments
  MODIFY COLUMN tenant_id BIGINT UNSIGNED NULL,
  ADD COLUMN write_off_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER amount,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER notes,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- changeset posyard:017-customer-payments-head-office-soft-delete
-- comment: Support consolidated Head Office customer settlements (tenant_id NULL) and soft delete
ALTER TABLE customer_payments
  MODIFY COLUMN tenant_id BIGINT UNSIGNED NULL,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER notes,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- changeset posyard:018-sales-transport-and-soft-delete
-- comment: Link transport vehicles and freight payout tracking to sales, add soft delete columns
ALTER TABLE sales
  ADD COLUMN transport_vehicle_id BIGINT UNSIGNED NULL AFTER vehicle_number,
  ADD COLUMN transport_cost DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER balance_amount,
  ADD COLUMN transport_payment_status ENUM('NONE', 'PAID', 'PARTIAL', 'CREDIT') NOT NULL DEFAULT 'NONE' AFTER transport_cost,
  ADD COLUMN transport_paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER transport_payment_status,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER comments,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at,
  ADD KEY idx_sales_transport_vehicle (transport_vehicle_id),
  ADD CONSTRAINT fk_sales_transport_vehicle FOREIGN KEY (transport_vehicle_id) REFERENCES transport_vehicles (id) ON DELETE SET NULL;

-- changeset posyard:019-purchase-orders-soft-delete
-- comment: Add soft delete columns to purchase_orders
ALTER TABLE purchase_orders
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER comments,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- changeset posyard:020-accounting-other-details-soft-delete
-- comment: Add other_category_details field and soft delete columns to accounting_entries
ALTER TABLE accounting_entries
  ADD COLUMN other_category_details VARCHAR(200) NULL AFTER category,
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER notes,
  ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;
