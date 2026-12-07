export const BOARD_DESCRIPTION_PREVIEW_LENGTH = 240;
export const BOARD_DESCRIPTION_INLINE_EDIT_LIMIT = 4_000;

// Native Text lays out its entire input before applying numberOfLines.
// Bound the preview before it crosses the native bridge; retain the original
// description in the API data and when saving unrelated board settings.
export function boardDescriptionPreview(description: string) {
  if (description.length <= BOARD_DESCRIPTION_PREVIEW_LENGTH)
    return description;
  const excerpt = description.slice(0, BOARD_DESCRIPTION_PREVIEW_LENGTH);
  return `${excerpt.replace(/[\uD800-\uDBFF]$/, "").trimEnd()}...`;
}
