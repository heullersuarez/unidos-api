const { cleanPhoneNumber, toE164PhoneNumber } = require('../utils/phone');

let cachedTwilioClient;

function getSMSProvider() {
  return process.env.SMS_PROVIDER || 'test';
}

function getTwilioClient() {
  if (cachedTwilioClient) {
    return cachedTwilioClient;
  }

  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN) {
    throw new Error('Configure TWILIO_ACCOUNT_SID e TWILIO_AUTH_TOKEN para envio de SMS');
  }

  const twilio = require('twilio');
  cachedTwilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  return cachedTwilioClient;
}

function buildOTPMessage(code) {
  const appName = process.env.SMS_APP_NAME || 'UNIDOS API';
  return `${appName}: seu codigo de recuperacao de senha e ${code}. Valido por 5 minutos.`;
}

async function sendOTPCodeSMS({ phoneNumber, code }) {
  const provider = getSMSProvider();
  const cleanPhone = cleanPhoneNumber(phoneNumber);
  const recipient = toE164PhoneNumber(cleanPhone, process.env.SMS_COUNTRY_CODE || '55');
  const message = buildOTPMessage(code);

  if (provider === 'test') {
    console.log(`[SMS:TEST] OTP para ${recipient}: ${message}`);
    return { provider, to: recipient };
  }

  if (provider !== 'twilio') {
    throw new Error(`Provedor de SMS não suportado: ${provider}`);
  }

  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!messagingServiceSid && !from) {
    throw new Error('Configure TWILIO_MESSAGING_SERVICE_SID ou TWILIO_FROM_NUMBER para envio de SMS');
  }

  const client = getTwilioClient();
  const payload = {
    body: message,
    to: recipient,
  };

  if (messagingServiceSid) {
    payload.messagingServiceSid = messagingServiceSid;
  } else {
    payload.from = from;
  }

  const response = await client.messages.create(payload);

  return {
    provider,
    to: recipient,
    sid: response.sid,
    status: response.status,
  };
}

module.exports = {
  sendOTPCodeSMS,
};