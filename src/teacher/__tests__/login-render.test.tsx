import { render } from '@testing-library/react-native';
import LoginScreen from '../../../app/(auth)/login';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@teacher/features/auth/hooks', () => ({
  useLogin: () => ({
    login: jest.fn(async () => undefined),
    isSubmitting: false,
    loginError: null,
    requiresSchoolCode: false,
    clearLoginError: jest.fn(),
  }),
}));

it('renders the login screen with the default branding and form', async () => {
  const { getByText, getByLabelText } = await render(<LoginScreen />);
  expect(getByText('InstiFlow Teacher')).toBeTruthy();
  expect(() => getByText('Greenfield International School')).toThrow();
  expect(getByText('Welcome back')).toBeTruthy();
  expect(getByLabelText('Email')).toBeTruthy();
  expect(getByLabelText('Password')).toBeTruthy();
  expect(getByText('Sign in')).toBeTruthy();
});
