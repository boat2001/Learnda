// Kill switches for product areas that are temporarily dormant.
// Flip a flag to `true` to bring that feature back everywhere it's wired in
// (nav entries, routes, share menus). See docs/dormant-features.md for the
// full list of touch points and the re-enable checklist for each feature.
export const FEATURE_FLAGS = {
  studyGroups: false,
  community: false, // forum not launched yet
  learnerAccess: true,
};
