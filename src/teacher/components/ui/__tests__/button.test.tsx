import { fireEvent, render } from '@testing-library/react-native';

import { Button } from '../button';

describe('Button', () => {
  it('renders its label and handles presses', async () => {
    const onPress = jest.fn();
    const { getByText, getByRole } = await render(<Button label="Save" onPress={onPress} />);

    expect(getByText('Save')).toBeTruthy();
    fireEvent.press(getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire onPress while loading', async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(<Button label="Save" onPress={onPress} loading />);

    fireEvent.press(getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('respects the disabled prop', async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(<Button label="Save" onPress={onPress} disabled />);

    fireEvent.press(getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
