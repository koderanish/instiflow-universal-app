import { useMutation } from '@tanstack/react-query';

import { useAuthStore } from '@teacher/stores/auth-store';
import type { LoginCredentials } from '@teacher/types/auth';

export function useLogin() {
  const login = useAuthStore((state) => state.login);
  const loginError = useAuthStore((state) => state.loginError);
  const requiresSchoolCode = useAuthStore((state) => state.requiresSchoolCode);
  const clearLoginError = useAuthStore((state) => state.clearLoginError);

  const mutation = useMutation<void, Error, LoginCredentials>({
    mutationFn: (credentials) => login(credentials),
  });

  return {
    login: mutation.mutateAsync,
    isSubmitting: mutation.isPending,
    loginError: loginError ?? mutation.error?.message ?? null,
    requiresSchoolCode,
    clearLoginError,
  };
}
