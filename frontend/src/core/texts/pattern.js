// Patterns with letters of any alphabet (\p{L}). The Android app reads this code with two engines
// and one of them does not know \p{L}, so such a pattern is made only when somebody needs it.

/** Returns a function that gives the pattern and makes it only once. */
export function latePattern(text, flags) {
  let pattern = null;
  return () => {
    pattern ??= new RegExp(text, flags);
    return pattern;
  };
}
