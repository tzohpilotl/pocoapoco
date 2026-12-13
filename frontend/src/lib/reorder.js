// Return a new array with the element at `from` moved to index `to`.
// Pure (does not mutate the input); out-of-range or no-op moves return a copy
// unchanged. Used by the create-project form's drag-to-reorder status list.
export function moveItem(array, from, to) {
  const copy = array.slice();
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= copy.length ||
    to >= copy.length
  ) {
    return copy;
  }
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}
