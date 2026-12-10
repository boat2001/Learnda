// Kill switches for product areas that are temporarily dormant.
// Flip a flag to `true` to bring that feature back everywhere it's wired in
// (nav entries, routes, share menus). See docs/dormant-features.md for the
// full list of touch points and the re-enable checklist for each feature.
export const FEATURE_FLAGS = {
  studyGroups: false,
  community: false, // forum not launched yet
  // Learners sign in with their photo on a remembered device, a Learnda ID +
  // PIN, or the parent's phone. Email and Google stay reachable behind "Use
  // email instead"; set VITE_LEARNER_ACCESS=false to make them the default again.
  learnerAccess: import.meta.env.VITE_LEARNER_ACCESS !== 'false',
};
