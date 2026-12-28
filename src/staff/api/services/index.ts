import { ApiClient } from '../client';
import { secureTokenStorage } from '../token-storage';
import { createAuthService } from './auth.service';
import { createDutiesService } from './duties.service';
import { createPayService } from './pay.service';
import { createRoleDashboardsService } from './role-dashboards.service';
import { createStaffService } from './staff.service';

export const apiClient = new ApiClient({ tokens: secureTokenStorage });

export const authApi = createAuthService(apiClient);
export const staffApi = createStaffService(apiClient);
export const payApi = createPayService(apiClient);
export const dutiesApi = createDutiesService(apiClient);
export const roleDashboardsApi = createRoleDashboardsService(apiClient);

export { ApiError } from '../client';
