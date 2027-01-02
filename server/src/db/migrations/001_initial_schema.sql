-- liquibase formatted sql
-- PosYard Consolidated Initial Schema (Fresh Database Setup)
-- Includes all modules: Users/Tenants, Vendors, Products & Per-Yard Stock, Customers,
-- Transport Vehicles, Purchase Orders, Sales (with Cost/Margin Snapshot), Accounting Vouchers,
-- Opening Balances, Daily Cash Drawer Opening & Closing Checks, Staff Attendance & Payroll,
-- Per-Yard Thermal Printer Settings, and Global Application Settings.

-- changeset posyard:001-create-users
-- comment: Create users table where regular users represent yards/tenants and super admins represent Head Office
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL,
  email VARCHAR(190) NULL,
  password_hash VARCHAR(255) NOT NULL,
  business_name VARCHAR(200) NOT NULL DEFAULT 'Building Materials Yard',
  phone VARCHAR(40) NULL,
  address TEXT NULL,
  gst_number VARCHAR(40) NULL,
  is_super_admin TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_super_admin (is_super_admin),
  KEY idx_users_deleted (is_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:002-create-vendors
-- comment: Common suppliers catalog across all yards (tenant_id NULL for shared entities)
CREATE TABLE IF NOT EXISTS vendors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  name VARCHAR(180) NOT NULL,
  contact_person VARCHAR(150) NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(190) NULL,
  address TEXT NULL,
  gst_number VARCHAR(40) NULL,
  supplied_products VARCHAR(500) NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_vendors_tenant (tenant_id),
  KEY idx_vendors_tenant_name (tenant_id, name),
  KEY idx_vendors_deleted (is_deleted),
  CONSTRAINT fk_vendors_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:003-create-products-and-stocks
-- comment: Common product catalog (Foot/Ton units, Percent/Fixed margin) with per-yard stock tracking
CREATE TABLE IF NOT EXISTS products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  name VARCHAR(180) NOT NULL,
  sku VARCHAR(80) NULL,
  category VARCHAR(120) NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'Foot',
  purchase_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  margin_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT',
  margin_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  margin_percent DECIMAL(7,2) NOT NULL DEFAULT 0.00,
  selling_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  stock_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  low_stock_threshold DECIMAL(14,3) NOT NULL DEFAULT 10.000,
  hsn_code VARCHAR(40) NULL,
  default_gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_products_tenant (tenant_id),
  KEY idx_products_tenant_name (tenant_id, name),
  KEY idx_products_tenant_category (tenant_id, category),
  KEY idx_products_deleted (is_deleted),
  CONSTRAINT fk_products_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- changeset posyard:004-create-customers
-- comment: Common customers catalog (Walk-in, Registered company, Vehicle driver)
CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  name VARCHAR(180) NOT NULL,
  customer_type ENUM('WALK_IN', 'REGISTERED', 'DRIVER') NOT NULL DEFAULT 'WALK_IN',
  company_name VARCHAR(200) NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(190) NULL,
  address TEXT NULL,
  gst_number VARCHAR(40) NULL,
  vehicle_number VARCHAR(60) NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_customers_tenant (tenant_id),
  KEY idx_customers_tenant_type (tenant_id, customer_type),
  KEY idx_customers_tenant_name (tenant_id, name),
  KEY idx_customers_deleted (is_deleted),
  CONSTRAINT fk_customers_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:005-create-transport-vehicles
-- comment: Linked transport vehicles and payout tracking (tenant_id NULL means Head Office payment)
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
  KEY idx_veh_pay_deleted (is_deleted),
  CONSTRAINT fk_veh_pay_vehicle FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles (id) ON DELETE RESTRICT,
  CONSTRAINT fk_veh_pay_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:006-create-purchase-orders
-- comment: Yard-scoped wholesale purchase orders and items
CREATE TABLE IF NOT EXISTS purchase_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  po_number VARCHAR(60) NOT NULL,
  vendor_id BIGINT UNSIGNED NOT NULL,
  order_date DATE NOT NULL,
  vehicle_number VARCHAR(60) NULL,
  driver_name VARCHAR(150) NULL,
  driver_phone VARCHAR(40) NULL,
  transporter_name VARCHAR(180) NULL,
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status ENUM('RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'RECEIVED',
  comments TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_po_tenant_number (tenant_id, po_number),
  KEY idx_po_tenant_date (tenant_id, order_date),
  KEY idx_po_vendor (vendor_id),
  KEY idx_po_deleted (is_deleted),
  CONSTRAINT fk_po_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_po_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'Foot',
  quantity DECIMAL(14,3) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  line_total DECIMAL(14,2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_poi_tenant (tenant_id),
  KEY idx_poi_order (purchase_order_id),
  KEY idx_poi_product (product_id),
  CONSTRAINT fk_poi_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_order FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:007-create-vendor-payments
-- comment: Vendor payouts and write-off discounts (tenant_id NULL means consolidated Head Office payout)
CREATE TABLE IF NOT EXISTS vendor_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  vendor_id BIGINT UNSIGNED NOT NULL,
  payment_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  write_off_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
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
  KEY idx_vp_tenant_vendor (tenant_id, vendor_id),
  KEY idx_vp_tenant_date (tenant_id, payment_date),
  KEY idx_vp_deleted (is_deleted),
  CONSTRAINT fk_vp_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_vp_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:008-create-sales
-- comment: Yard-scoped retail sales with linked transport vehicle, GST-bill flag, and cost/margin/profit snapshots
CREATE TABLE IF NOT EXISTS sales (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  invoice_number VARCHAR(60) NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  customer_name VARCHAR(180) NOT NULL,
  customer_type ENUM('WALK_IN', 'REGISTERED', 'DRIVER') NOT NULL DEFAULT 'WALK_IN',
  customer_phone VARCHAR(40) NULL,
  customer_gst VARCHAR(40) NULL,
  vehicle_number VARCHAR(60) NULL,
  transport_vehicle_id BIGINT UNSIGNED NULL,
  sale_date DATE NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  discount_type ENUM('FLAT', 'PERCENT') NOT NULL DEFAULT 'FLAT',
  discount_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  is_gst_applied TINYINT(1) NOT NULL DEFAULT 0,
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  gst_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  final_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  balance_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  transport_cost DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  transport_payment_status ENUM('NONE', 'PAID', 'PARTIAL', 'CREDIT') NOT NULL DEFAULT 'NONE',
  transport_paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'CREDIT', 'OTHER') NOT NULL DEFAULT 'CASH',
  payment_status ENUM('PAID', 'PARTIAL', 'CREDIT') NOT NULL DEFAULT 'PAID',
  status ENUM('COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'COMPLETED',
  comments TEXT NULL,
  show_notes_on_invoice TINYINT(1) NOT NULL DEFAULT 0,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sales_tenant_invoice (tenant_id, invoice_number),
  KEY idx_sales_tenant_date (tenant_id, sale_date),
  KEY idx_sales_customer (customer_id),
  KEY idx_sales_tenant_status (tenant_id, status),
  KEY idx_sales_transport_vehicle (transport_vehicle_id),
  KEY idx_sales_deleted (is_deleted),
  CONSTRAINT fk_sales_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_sales_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  CONSTRAINT fk_sales_transport_vehicle FOREIGN KEY (transport_vehicle_id) REFERENCES transport_vehicles (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sale_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  sale_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  hsn_code VARCHAR(40) NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'Foot',
  quantity DECIMAL(14,3) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  cost_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  margin_type ENUM('PERCENT', 'FIXED') NOT NULL DEFAULT 'PERCENT',
  margin_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(14,2) NOT NULL,
  profit_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_si_tenant (tenant_id),
  KEY idx_si_sale (sale_id),
  KEY idx_si_product (product_id),
  CONSTRAINT fk_si_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_si_sale FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE,
  CONSTRAINT fk_si_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:009-create-customer-payments
-- comment: Customer credit settlements (tenant_id NULL means consolidated Head Office receipt)
CREATE TABLE IF NOT EXISTS customer_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  sale_id BIGINT UNSIGNED NULL,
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
  KEY idx_cp_tenant_customer (tenant_id, customer_id),
  KEY idx_cp_tenant_date (tenant_id, payment_date),
  KEY idx_cp_deleted (is_deleted),
  CONSTRAINT fk_cp_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_cp_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_cp_sale FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:010-create-accounting-and-cash-drawer
-- comment: Accounting vouchers, opening cash/bank settings, and daily cash drawer opening/closing checks
CREATE TABLE IF NOT EXISTS accounting_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  entry_date DATE NOT NULL,
  entry_type ENUM('DEBIT', 'CREDIT') NOT NULL,
  voucher_type ENUM('PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL') NOT NULL DEFAULT 'PAYMENT',
  category VARCHAR(120) NOT NULL,
  other_category_details VARCHAR(200) NULL,
  title VARCHAR(200) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER') NOT NULL DEFAULT 'CASH',
  to_payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER') NULL,
  is_petty_cash TINYINT(1) NOT NULL DEFAULT 0,
  party_name VARCHAR(180) NULL,
  reference_no VARCHAR(120) NULL,
  notes TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ae_tenant_date (tenant_id, entry_date),
  KEY idx_ae_tenant_type (tenant_id, entry_type),
  KEY idx_ae_tenant_category (tenant_id, category),
  KEY idx_ae_deleted (is_deleted),
  CONSTRAINT fk_ae_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS daily_cash_checks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  check_date DATE NOT NULL,
  expected_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  counted_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  difference DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(500) NULL,
  is_closed TINYINT(1) NOT NULL DEFAULT 0,
  closing_expected_cash DECIMAL(14,2) NULL,
  closing_counted_cash DECIMAL(14,2) NULL,
  closing_difference DECIMAL(14,2) NULL,
  closing_notes VARCHAR(500) NULL,
  closed_by BIGINT UNSIGNED NULL,
  closed_at DATETIME NULL,
  checked_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dcc_tenant_date (tenant_id, check_date),
  KEY idx_dcc_date (check_date),
  CONSTRAINT fk_dcc_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:011-create-staff-module
-- comment: Staff directory (Yard or Head Office), wage history, daily attendance snapshots, and payouts (HO/Yard)
CREATE TABLE IF NOT EXISTS staff (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NULL,
  role_title VARCHAR(120) NULL,
  wage_type ENUM('DAILY', 'MONTHLY') NOT NULL DEFAULT 'DAILY',
  wage_rate DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  joining_date DATE NULL,
  notes VARCHAR(1000) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_staff_tenant (tenant_id),
  KEY idx_staff_deleted (is_deleted),
  CONSTRAINT fk_staff_tenant FOREIGN KEY (tenant_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_wage_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  staff_id BIGINT UNSIGNED NOT NULL,
  wage_type ENUM('DAILY', 'MONTHLY') NOT NULL,
  wage_rate DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  previous_wage_type ENUM('DAILY', 'MONTHLY') NULL,
  previous_wage_rate DECIMAL(12,2) NULL,
  effective_from DATE NOT NULL,
  notes VARCHAR(500) NULL,
  changed_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_swh_staff (staff_id),
  CONSTRAINT fk_swh_staff FOREIGN KEY (staff_id) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_attendance (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  staff_id BIGINT UNSIGNED NOT NULL,
  tenant_id BIGINT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  status ENUM('PRESENT', 'HALF_DAY', 'ABSENT', 'PAID_LEAVE') NOT NULL DEFAULT 'PRESENT',
  wage_type ENUM('DAILY', 'MONTHLY') NOT NULL,
  wage_rate DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  earned_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes VARCHAR(500) NULL,
  marked_by BIGINT UNSIGNED NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_attendance_day (staff_id, attendance_date),
  KEY idx_sa_tenant_date (tenant_id, attendance_date),
  KEY idx_sa_date (attendance_date),
  CONSTRAINT fk_sa_staff FOREIGN KEY (staff_id) REFERENCES staff (id),
  CONSTRAINT fk_sa_tenant FOREIGN KEY (tenant_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  staff_id BIGINT UNSIGNED NOT NULL,
  tenant_id BIGINT UNSIGNED NULL,
  payment_date DATE NOT NULL,
  payment_type ENUM('SALARY', 'ADVANCE', 'EXTRA') NOT NULL DEFAULT 'SALARY',
  amount DECIMAL(12,2) NOT NULL,
  payment_mode ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER') NOT NULL DEFAULT 'CASH',
  reference_no VARCHAR(120) NULL,
  notes VARCHAR(1000) NULL,
  created_by BIGINT UNSIGNED NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sp_staff (staff_id),
  KEY idx_sp_tenant_date (tenant_id, payment_date),
  KEY idx_sp_deleted (is_deleted),
  CONSTRAINT fk_sp_staff FOREIGN KEY (staff_id) REFERENCES staff (id),
  CONSTRAINT fk_sp_tenant FOREIGN KEY (tenant_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:012-create-printer-settings
-- comment: Per-yard local print agent configuration and customizable thermal gate pass template
CREATE TABLE IF NOT EXISTS printer_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  agent_host VARCHAR(120) NOT NULL DEFAULT 'localhost',
  agent_port INT UNSIGNED NOT NULL DEFAULT 8000,
  printer_name VARCHAR(255) NULL,
  paper_width VARCHAR(10) NOT NULL DEFAULT '58mm',
  auto_print_on_sale TINYINT(1) NOT NULL DEFAULT 1,
  require_agent_for_sales TINYINT(1) NOT NULL DEFAULT 1,
  print_config_json TEXT NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_printer_settings_tenant (tenant_id),
  CONSTRAINT fk_printer_settings_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- changeset posyard:013-create-app-settings
-- comment: Global application settings shared across all tenants and logins (default business_name = Default)
CREATE TABLE IF NOT EXISTS app_settings (
  id INT UNSIGNED NOT NULL PRIMARY KEY,
  business_name VARCHAR(150) NOT NULL DEFAULT 'Default',
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO app_settings (id, business_name) VALUES (1, 'Default');
