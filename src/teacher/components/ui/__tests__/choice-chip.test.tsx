import { fireEvent, render } from '@testing-library/react-native';

import { ChoiceChip } from '../choice-chip';

describe('ChoiceChip', () => {
  it('reports a selected chip as checked and forwards layout', async () => {
    const onLayout = jest.fn();
    const { getByRole } = await render(
      <ChoiceChip label="Class 1 B English" selected onPress={jest.fn()} onLayout={onLayout} />,
    );
    const chip = getByRole('radio');
    expect(chip.props.accessibilityState).toEqual(expect.objectContaining({ selected: true, checked: true }));
    fireEvent(chip, 'layout', { nativeEvent: { layout: { x: 640, y: 0, width: 180, height: 44 } } });
    expect(onLayout).toHaveBeenCalledTimes(1);
  });

  it('reports an unselected chip as unchecked', async () => {
    const { getByRole } = await render(
      <ChoiceChip label="Class 1 A English" selected={false} onPress={jest.fn()} />,
    );
    expect(getByRole('radio').props.accessibilityState).toEqual(expect.objectContaining({ selected: false, checked: false }));
  });
});
