import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from '../src/contracts/index.js';

describe('isAllowedPushEndpoint', () => {
  it('accepts the browser vendors push services', () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://db5p.notify.windows.com/?token=abc',
      'https://web.push.apple.com/abc',
    ]) {
      expect(isAllowedPushEndpoint(url), url).toBe(true);
    }
  });

  it('refuses anything else', () => {
    for (const url of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://169.254.169.254/latest/meta-data',
      'https://localhost/x',
      'https://fcm.googleapis.com.evil.test/x',
      'https://evilfcm.googleapis.com/x',
      'https://user:pw@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'not a url',
    ]) {
      expect(isAllowedPushEndpoint(url), url).toBe(false);
    }
  });
});
