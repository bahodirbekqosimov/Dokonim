// Newer JavaScript functions that the Lynx engine does not have yet. The shared core uses them.

/** Adds a function to a type, if the engine has no such function. */
function add(type, name, work) {
  if (!type.prototype[name]) {
    Object.defineProperty(type.prototype, name, { value: work, writable: true, configurable: true });
  }
}

/** list.at(-1) is the last one. */
function at(index) {
  return this[index < 0 ? this.length + index : index];
}

add(Array, 'at', at);
add(String, 'at', at);

/** Place of the last suitable one, or -1. */
add(Array, 'findLastIndex', function findLastIndex(isSuitable) {
  for (let index = this.length - 1; index >= 0; index -= 1) {
    if (isSuitable(this[index], index, this)) return index;
  }
  return -1;
});

/** Replaces every place where the text is found. */
add(String, 'replaceAll', function replaceAll(text, replacement) {
  return this.split(text).join(replacement);
});
