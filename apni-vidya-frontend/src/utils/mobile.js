export const mobileMessage = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
export const isMobile = value => /^[6-9]\d{9}$/.test(value);
export const mobileDigits = value => value.replace(/\D/g, '').replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '');
