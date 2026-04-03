function cleanPhoneNumber(phoneNumber) {
  if (typeof phoneNumber !== 'string') return '';
  return phoneNumber.replace(/\D/g, '');
}

function toE164PhoneNumber(phoneNumber, defaultCountryCode = '55') {
  let digits = cleanPhoneNumber(phoneNumber);

  if (!digits) {
    throw new Error('Telefone inválido para envio de SMS');
  }

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (digits.length === 10 || digits.length === 11) {
    digits = `${defaultCountryCode}${digits}`;
  }

  if (digits.length < 12 || digits.length > 15) {
    throw new Error('Telefone inválido para envio de SMS');
  }

  return `+${digits}`;
}

module.exports = {
  cleanPhoneNumber,
  toE164PhoneNumber,
};