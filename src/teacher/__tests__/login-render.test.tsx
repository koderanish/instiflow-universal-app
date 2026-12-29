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
    clearLoginError: jest.fn(),
  }),
}));

it('renders the Delhi Model login screen with school branding and no school-code field', async () => {
  const { getByText, getByLabelText, queryByLabelText } = await render(<LoginScreen />);
  expect(getByText('Delhi Model Public School')).toBeTruthy();
  expect(getByText('Powered by InstiFlow')).toBeTruthy();
  expect(queryByLabelText('School code')).toBeNull();
  expect(() => getByText('InstiFlow Teacher')).toThrow();
  expect(() => getByText('Greenfield International School')).toThrow();
  expect(getByText('Welcome back')).toBeTruthy();
  expect(getByLabelText('Email')).toBeTruthy();
  expect(getByLabelText('Password')).toBeTruthy();
  expect(getByText('Sign in')).toBeTruthy();
});
