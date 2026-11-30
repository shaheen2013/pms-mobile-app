import { expect, test } from '@jest/globals';
import { validateClientCode, validateEmail, validateVerificationCode } from '@/features/auth/validation';

test.each(['', '   ', 'a', '@example.com', 'a@b', 'a b@example.com', 'a@b@c.com', 'a\n@example.com'])('rejects malformed email %j', value => {
  expect(validateEmail(value)).not.toBeNull();
});
test.each(['person@example.com', ' first.last+test@example.co.uk '])('accepts valid email %j', value => {
  expect(validateEmail(value)).toBeNull();
});
test.each(['', '12345', '1234567', '１２３４５６', '١٢٣٤٥٦', '12 456', '12345a'])('rejects invalid OTP %j', value => {
  expect(validateVerificationCode(value)).not.toBeNull();
});
test.each(['000000', '123456', '999999'])('preserves six-digit OTP %j', value => {
  expect(validateVerificationCode(value)).toBeNull();
});
test.each(['', 'ABC12', 'ABC1234', 'abc123', 'AB C12', 'AB-123', '１２３４５６'])('rejects malformed demo client code %j', value => {
  expect(validateClientCode(value)).not.toBeNull();
});
