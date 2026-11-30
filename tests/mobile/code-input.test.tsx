import { fireEvent, render } from '@testing-library/react-native';
import { expect, test } from '@jest/globals';
import { useState } from 'react';
import { CodeInput, emptyCode } from '@/features/auth/components/code-input';

function Form({ mode = 'numeric' }: { mode?: 'numeric' | 'alphanumeric' }) {
  const [value, setValue] = useState(emptyCode);
  return <CodeInput value={value} onChange={setValue} mode={mode} />;
}

test('Apple OTP autofill replaces the full code, preserves leading zeroes and caps length', async () => {
  const view = await render(<Form />);
  const first = view.getByLabelText('Code digit 1');
  expect(first.props.textContentType).toBe('oneTimeCode');
  expect(first.props.autoComplete).toBe('one-time-code');
  expect(first.props.keyboardType).toBe('number-pad');
  await fireEvent.changeText(first, '012345678');
  expect(Array.from({ length: 6 }, (_, i) => view.getByLabelText(`Code digit ${i + 1}`).props.value).join('')).toBe('012345');
  await fireEvent.changeText(view.getByLabelText('Code digit 4'), '987654');
  expect(Array.from({ length: 6 }, (_, i) => view.getByLabelText(`Code digit ${i + 1}`).props.value).join('')).toBe('987654');
});

test('OTP strips letters, spaces and non-ASCII digits before distributing a paste', async () => {
  const view = await render(<Form />);
  await fireEvent.changeText(view.getByLabelText('Code digit 1'), 'a1 2-3４56');
  expect(Array.from({ length: 6 }, (_, i) => view.getByLabelText(`Code digit ${i + 1}`).props.value).join('')).toBe('12356');
});

test('client code uses text keyboard, uppercase and a six-character paste', async () => {
  const view = await render(<Form mode="alphanumeric" />);
  const first = view.getByLabelText('Access code character 1');
  expect(first.props.keyboardType).toBe('default');
  expect(first.props.autoComplete).toBe('off');
  await fireEvent.changeText(first, 'c7-f2 k9');
  expect(Array.from({ length: 6 }, (_, i) => view.getByLabelText(`Access code character ${i + 1}`).props.value).join('')).toBe('C7F2K9');
});
