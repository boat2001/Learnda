const fs = require('fs');
const path = require('path');
const vm = require('vm');

test('successful login returns its session while optional analytics is pending', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../frontend/src/services/authService.js'), 'utf8');
  const storage = new Map();
  const api = {
    auth: { login: jest.fn().mockResolvedValue({ success: true, token: 'session', user: { id: 1 } }) },
    analytics: { trackEvent: jest.fn(() => new Promise(() => {})) },
    setToken: jest.fn(),
  };
  const context = {
    api, ONBOARDING_STEPS: { DONE: 'DONE' }, getNextOnboardingStep: () => 'DONE',
    collectClientContext: () => ({}), sanitizeAuthContact: value => value.trim(),
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    console,
  };
  vm.runInNewContext(source.replace(/^import .*;\r?\n/gm, '').replace('export const authService =', 'const authService =').replace('export default authService;', 'this.service = authService;'), context);
  const result = await context.service.login(' parent@example.invalid ', 'password');
  expect(result.success).toBe(true);
  expect(api.setToken).toHaveBeenCalledWith('session');
  expect(storage.get('user')).toBe('{"id":1}');
});

test('placeholder Google client IDs are rejected before redirect', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../frontend/src/services/googleIdentityService.js'), 'utf8');
  const context = {};
  vm.runInNewContext(source.replaceAll('export const ', 'const ') + '\nthis.check = isGoogleClientIdConfigured;', context);
  expect(context.check('your-google-client-id.apps.googleusercontent.com')).toBe(false);
  expect(context.check('')).toBe(false);
  expect(context.check('123456789-abc123.apps.googleusercontent.com')).toBe(true);
});
