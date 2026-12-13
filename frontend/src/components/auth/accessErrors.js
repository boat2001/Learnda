// One place for what sign-in screens say when something goes wrong, so a
// learner, parent or teacher always gets a plain reason and a next step.
// `err` is an AccessError (services/learnerAccessApi.js): code, message,
// attemptsLeft, lockedUntil.

const minutesUntil = (until) => Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * who: 'learner' (default) or 'teacher'. Changes who to ask for help.
 */
export function accessErrorMessage(err, { who = 'learner' } = {}) {
  const teacher = who === 'teacher';
  switch (err?.code) {
    case 'OFFLINE':
      return 'No internet connection. Check your data or Wi-Fi, then try again.';
    case 'PIN_INCORRECT':
      return err.attemptsLeft > 0
        ? `That PIN is not right. ${plural(err.attemptsLeft, 'try')} left.`
        : 'That PIN is not right. Try again.';
    case 'PIN_LOCKED': {
      const wait = err.lockedUntil ? plural(minutesUntil(err.lockedUntil), 'minute') : '15 minutes';
      return teacher
        ? `Too many wrong PINs, so the account is resting for ${wait}. Or use your rescue code to make a new PIN.`
        : `Too many wrong PINs, so the account is resting for ${wait}. A parent can make a new PIN with their phone.`;
    }
    case 'PIN_INVALID':
      return err.message;
    case 'SIGN_IN_FAILED':
      return 'That Learnda ID or PIN is not right. Check the ID (like KAB427) and try again.';
    case 'NO_TEACHER':
      return 'No teacher account uses that number. Check it, or create a teacher account.';
    case 'RESCUE_FAILED':
      return 'That number and rescue code do not match. Check both, including letters that look alike.';
    case 'CONTACT_TAKEN':
      return 'That number already has an account. Sign in instead.';
    case 'DEVICE_FORGOTTEN':
      return 'This account was removed from this device. Sign in again to add it back.';
    case 'ACCOUNT_INACTIVE':
      return 'This account cannot sign in right now. Contact Learnda support from the Help page.';
    case 'PROOF_EXPIRED':
    case 'PROOF_REQUIRED':
      return 'That took a little long. Enter the phone number again.';
    case 'RATE_LIMITED':
      return 'Lots of tries from this network. Take a short break (about 15 minutes), then try again.';
    case 'PHONE_INVALID':
      return 'Enter a Ghana mobile number, like 024 123 4567.';
    default:
      if (err?.status >= 500 || !err?.message) return 'Something went wrong on our side. Please try again in a moment.';
      return err.message;
  }
}

export default accessErrorMessage;
