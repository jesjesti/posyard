const { HttpError } = require('../middleware/errorHandler');

/**
 * Returns the WHERE filter fragment and params for tenant-scoped reads.
 * - Normal users ALWAYS see only their own tenant_id (req.user.id).
 * - Super Admins can pass ?tenantId=all (or omit) to view ALL tenants,
 *   or ?tenantId=<id> to filter to a specific tenant.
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
    throw new HttpError(400, 'Invalid tenantId parameter.');
  }

  return {
    clause: `${columnRef} = ?`,
    params: [parsed],
    tenantId: parsed,
    isAllTenants: false,
  };
}

/**
 * Resolves the target tenant_id when creating a new record.
 * - Normal users ALWAYS write into their own tenant_id.
 * - Super Admins may specify body.tenant_id or query.tenantId, defaulting to their own ID.
 */
function getWriteTenantId(req) {
  if (!req.user.is_super_admin) {
    return req.user.id;
  }
  const raw = req.body?.tenant_id ?? req.query?.tenantId;
  if (raw && raw !== 'all') {
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new HttpError(400, 'Invalid tenant_id.');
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
  getWriteTenantId,
  getRecordTenantGuard,
};
