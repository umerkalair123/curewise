export function isEmail(value) {
  return /\S+@\S+\.\S+/.test(value);
}

export function validatePassword(password) {
  if (!password || password.length < 8) {
    return "Password must be at least 8 characters.";
  }

  return "";
}

export function required(value, label) {
  return value?.toString().trim() ? "" : `${label} is required.`;
}
