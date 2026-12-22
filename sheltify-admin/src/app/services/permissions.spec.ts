import { hasPermission, PERMISSIONS } from './permissions';

describe('hasPermission', () => {
  it('grants super admins everything', () => {
    expect(PERMISSIONS.every(permission => hasPermission({ Role: 'SUPERADMIN', Permissions: null }, permission))).toBe(true);
  });

  it('grants users only their permissions', () => {
    const user = { Role: 'USER', Permissions: ['MEDIA' as const] };
    expect(PERMISSIONS.filter(permission => hasPermission(user, permission))).toEqual(['MEDIA']);
    expect(PERMISSIONS.some(permission => hasPermission({ Role: 'USER', Permissions: null }, permission))).toBe(false);
  });

  it('includes the patrons in the animals, but not the other way round', () => {
    expect(hasPermission({ Role: 'USER', Permissions: ['ANIMALS'] }, 'PATRONS')).toBe(true);
    expect(hasPermission({ Role: 'USER', Permissions: ['PATRONS'] }, 'ANIMALS')).toBe(false);
  });
});
