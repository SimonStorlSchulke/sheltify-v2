import { CmsUser } from '@app/services/auth.service';

export const USER_ROLES: CmsUser['Role'][] = ['SUPERADMIN', 'ADMIN', 'EDITOR', 'UPLOADER', 'READONLY'];
