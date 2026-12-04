export function validateEmail(email: string): string | null {
  if (!email.trim()) return "Enter your email address to continue.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return "Enter a valid email address.";
  return null;
}

export function validatePassword(password: string, minLength = 6): string | null {
  if (!password) return "Enter your password to continue.";
  if (password.length < minLength) {
    return `Enter a password with at least ${minLength} characters.`;
  }
  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | null {
  if (!confirmPassword) return "Confirm your new password.";
  if (password !== confirmPassword) return "Passwords do not match.";
  return null;
}

export function validateVerificationCode(code: string): string | null {
  return /^\d{6}$/.test(code)
    ? null
    : "Enter all 6 digits of your verification code.";
}

export function validateClientCode(code: string): string | null {
  return /^[A-Z0-9]{6}$/.test(code)
    ? null
    : "Enter the 6-character access code from your project team.";
}

export function validateClientAccessInput(value: string): string | null {
  return /^[A-Za-z0-9._-]{6,}$/.test(value.trim())
    ? null
    : "Enter a valid access code or token (at least 6 characters).";
}
