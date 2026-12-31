const { HttpError } = require('../middleware/errorHandler');

/**
 * Returns the WHERE filter fragment and params for tenant-scoped reads (e.g. Sales, Purchase Orders, Accounting).
 * - Normal users ALWAYS see only their own yard's data (req.user.id).
 * - Super Admins can pass ?tenantId=all (or omit) to view ALL yards combined,
 *   or ?tenantId=<id> to filter to a specific yard.
 */
function getReadTenantScope(req, columnRef = 'tenant_id') {
  if (!req.user.is_super_admin) {
    return {
      clause: `${columnRef} = ?`,
      params: [req.user.id],
      tenantId: req.user.id,
      isAllTenants: false,
    };
  }

  const raw = req.query.tenantId;
  if (!raw || raw === 'all') {
    return {
      clause: '1=1',
      params: [],
      tenantId: null,
      isAllTenants: true,
    };
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid yard/tenant filter.');
  }

  return {
    clause: `${columnRef} = ?`,
    params: [parsed],
    tenantId: parsed,
    isAllTenants: false,
  };
}

/**
 * Resolves the target yard tenant_id for a Sale or Purchase Order.
 * Super Admin MUST explicitly pick a yard (non-super-admin tenant); they cannot make direct sales/purchases under Head Office.
 */
async function resolveYardTenantId(conn, req) {
  if (!req.user.is_super_admin) {
    return req.user.id;
  }
  const raw = req.body?.tenant_id ?? req.query?.tenantId;
  if (!raw || raw === 'all') {
    throw new HttpError(400, 'Super Admin must select which Yard this transaction is for.');
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid yard selected.');
  }
  const [rows] = await conn.query(
    `SELECT id, is_super_admin, is_active, is_deleted FROM users WHERE id = ? LIMIT 1`,
    [parsed]
  );
  if (!rows.length || rows[0].is_deleted || !rows[0].is_active) {
    throw new HttpError(400, 'Selected yard account was not found or is inactive.');
  }
  if (rows[0].is_super_admin) {
    throw new HttpError(400, 'Head Office (Super Admin) cannot record sales or purchases directly. Please select a Yard.');
  }
  return parsed;
}

/**
 * Resolves the tenant_id for a payment/settlement (Vendor, Customer, Transport Vehicle).
 * - Normal user: ALWAYS their own yard ID (req.user.id).
 * - Super Admin: NULL (represents a consolidated Head Office payment), unless they explicitly pick a yard ID.
 */
function resolvePaymentTenantId(req) {
  if (!req.user.is_super_admin) {
    return req.user.id;
  }
  const raw = req.body?.tenant_id ?? req.query?.tenantId;
  if (!raw || raw === 'all' || raw === 'head_office') {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid yard selected for payment.');
  }
  return parsed;
}

/**
 * Resolves the tenant_id for Accounting entries.
 * - Normal user: req.user.id.
 * - Super Admin: optional yard ID or their own Head Office user ID (req.user.id).
 */
function getWriteTenantId(req) {
  if (!req.user.is_super_admin) {
    return req.user.id;
  }
  const raw = req.body?.tenant_id ?? req.query?.tenantId;
  if (raw && raw !== 'all') {
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new HttpError(400, 'Invalid yard selected.');
    }
    return parsed;
  }
  return req.user.id;
}

/**
 * Appends a tenant guard for single-record operations (update/delete/detail).
 */
function getRecordTenantGuard(req, columnRef = 'tenant_id') {
  if (req.user.is_super_admin) {
    return { clause: '1=1', params: [] };
  }
  return { clause: `${columnRef} = ?`, params: [req.user.id] };
}

module.exports = {
  getReadTenantScope,
  resolveYardTenantId,
  resolvePaymentTenantId,
  getWriteTenantId,
  getRecordTenantGuard,
};
