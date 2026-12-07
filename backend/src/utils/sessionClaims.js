// utils/sessionClaims.js
//
// Two kinds of session share the same JWTs:
//   * Password sessions (email/phone + password, Google): one device at a
//     time. The token carries user.session_token, and a new login replaces it.
//   * Device sessions (learner access): many devices at once. The token
//     carries `dcid`, the remembered-device credential, and stays valid until
//     that credential is revoked.

const DEVICE_SESSION = 'device';

/** JWT claims for a user's session, device-backed when deviceCredentialId is given. */
const deviceSessionClaims = (user, deviceCredentialId = null) => (
  deviceCredentialId
    ? { sessionToken: DEVICE_SESSION, dcid: String(deviceCredentialId) }
    : { sessionToken: user.session_token }
);

/** True if a decoded token's session is still valid for `user`. */
async function isSessionLive(decoded, user) {
  if (!decoded || !user || !decoded.sessionToken) return false;
  if (decoded.dcid) {
    // Lazy require: models load after this util in some entry points.
    const { isDeviceSessionLive } = require('../services/learnerAccess');
    return decoded.sessionToken === DEVICE_SESSION && isDeviceSessionLive(decoded.dcid, user.id);
  }
  return decoded.sessionToken === user.session_token;
}

module.exports = { DEVICE_SESSION, deviceSessionClaims, isSessionLive };
