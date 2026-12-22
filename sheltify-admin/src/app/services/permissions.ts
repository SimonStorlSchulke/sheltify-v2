export type Permission = 'ANIMALS' | 'PATRONS' | 'MEDIA' | 'PAGES' | 'BLOGS' | 'HOME_FOUND' | 'ORGANISATION';

export const PERMISSION_LABELS: Record<Permission, string> = {
  ANIMALS: 'Tiere (und deren Artikel) bearbeiten',
  PATRONS: 'Tierpatenschaften eintragen',
  MEDIA: 'Medien hochladen und bearbeiten',
  PAGES: 'Seiten bearbeiten',
  BLOGS: 'Blogs bearbeiten',
  HOME_FOUND: 'Rückmeldungen eintragen',
  ORGANISATION: 'Organisationsdaten bearbeiten',
};

export const PERMISSIONS = Object.keys(PERMISSION_LABELS) as Permission[];

/** Same rules as `User.HasPermission` in the backend. */
export function hasPermission(user: { Role: string, Permissions: Permission[] | null }, permission: Permission): boolean {
  return user.Role === 'SUPERADMIN'
    || !!user.Permissions?.includes(permission)
    || (permission === 'PATRONS' && !!user.Permissions?.includes('ANIMALS'));
}
