import { ApiClient } from '../client';
import { secureTokenStorage } from '../token-storage';
import { createAuthService } from './auth.service';
import { createDutiesService } from './duties.service';
import { createPayService } from './pay.service';
import { createStaffService } from './staff.service';

export const apiClient = new ApiClient({ tokens: secureTokenStorage });

export const authApi = createAuthService(apiClient);
export const staffApi = createStaffService(apiClient);
export const payApi = createPayService(apiClient);
export const dutiesApi = createDutiesService(apiClient);

export { ApiError } from '../client';
