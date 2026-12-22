const sendMail = jest.fn();
const createTransport = jest.fn(() => ({ sendMail }));
const createTestAccount = jest.fn();
const getTestMessageUrl = jest.fn();

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: (...a: unknown[]) => (createTransport as any)(...a),
    createTestAccount: (...a: unknown[]) => (createTestAccount as any)(...a),
    getTestMessageUrl: (...a: unknown[]) => (getTestMessageUrl as any)(...a),
  },
}));

const ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'] as const;
const savedEnv: Record<string, string | undefined> = {};

function load() {
  let mod: typeof import('./emailService');
  jest.isolateModules(() => {
    mod = require('./emailService');
  });
  return mod!;
}

beforeEach(() => {
  ENV_KEYS.forEach((k) => { savedEnv[k] = process.env[k]; delete process.env[k]; });
  sendMail.mockReset().mockResolvedValue({ messageId: 'x' });
  createTransport.mockClear();
  createTestAccount.mockReset().mockResolvedValue({ user: 'eth-user', pass: 'eth-pass' });
  getTestMessageUrl.mockReset().mockReturnValue(false);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  ENV_KEYS.forEach((k) => { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; });
  jest.restoreAllMocks();
});

describe('sendOtpEmail', () => {
  it('uses an Ethereal test account when no SMTP host is configured and logs the preview URL', async () => {
    getTestMessageUrl.mockReturnValue('https://ethereal.email/preview/abc');
    const { sendOtpEmail } = load();
    await sendOtpEmail('a@b.co', '123456', 'Asha');
    expect(createTestAccount).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: 'smtp.ethereal.email' }));
    expect(console.log).toHaveBeenCalledWith('[emailService] Preview URL:', 'https://ethereal.email/preview/abc');
  });

  it('sends the code to the recipient with the default sender', async () => {
    const { sendOtpEmail } = load();
    await sendOtpEmail('a@b.co', '654321', 'Asha');
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('a@b.co');
    expect(mail.from).toContain('Olai');
    expect(mail.text).toContain('654321');
    expect(mail.text).toContain('Asha');
    expect(mail.html).toContain('654321');
  });

  it('uses the configured SMTP server, port, credentials and sender', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    process.env.SMTP_FROM = 'Me <me@example.com>';
    const { sendOtpEmail } = load();
    await sendOtpEmail('a@b.co', '111111', 'Asha');
    expect(createTestAccount).not.toHaveBeenCalled();
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com', port: 465, secure: true, auth: { user: 'user', pass: 'pass' },
    });
    expect(sendMail.mock.calls[0][0].from).toBe('Me <me@example.com>');
  });

  it('defaults to port 587 (not secure) and reuses the transporter', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    const { sendOtpEmail } = load();
    await sendOtpEmail('a@b.co', '111111', 'A');
    await sendOtpEmail('c@d.co', '222222', 'B');
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false }));
  });

  it('treats SMTP_HOST=ethereal as the test account', async () => {
    process.env.SMTP_HOST = 'Ethereal';
    const { sendOtpEmail } = load();
    await sendOtpEmail('a@b.co', '111111', 'A');
    expect(createTestAccount).toHaveBeenCalled();
  });

  it('propagates send failures to the caller', async () => {
    sendMail.mockRejectedValue(new Error('boom'));
    const { sendOtpEmail } = load();
    await expect(sendOtpEmail('a@b.co', '111111', 'A')).rejects.toThrow('boom');
  });
});
