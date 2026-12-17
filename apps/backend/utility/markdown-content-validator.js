const { marked } = require("marked");

const { MESSAGE_LINK_SCHEMES, MESSAGE_IMAGE_SCHEMES } = require("../constants/message-constants");

/**
 * Inclusive UTF-16 code unit ranges that messages may not contain: C0 controls except tab, line feed
 * and carriage return; DEL and C1 controls; and the bidirectional embedding, override and isolate
 * characters, which can make text display differently from its content.
 */
const DISALLOWED_CHARACTER_RANGES = Object.freeze([
  [0x00, 0x08],
  [0x0b, 0x0c],
  [0x0e, 0x1f],
  [0x7f, 0x9f],
  [0x202a, 0x202e],
  [0x2066, 0x2069],
]);
const URL_SCHEME_PATTERN = /^([a-z][a-z0-9+.-]*):/i;
const RELATIVE_URL_START_PATTERN = /^(\/|#|\?|\.\/|\.\.\/)/;
const URL_LEADING_SEGMENT_END_PATTERN = /[/?#]/;
// A leading segment with any of these could be a scheme hidden from the scheme pattern, for example an
// entity (`javascript&#58;`), a percent escape, a backslash or embedded whitespace.
const UNSAFE_LEADING_SEGMENT_PATTERN = /[:&%\\\s]/;

const VALIDATION_ERROR = Object.freeze({
  HTML_NOT_ALLOWED: "HTML_NOT_ALLOWED",
  UNSAFE_LINK: "UNSAFE_LINK",
  DISALLOWED_CHARACTERS: "DISALLOWED_CHARACTERS",
});

/**
 * True when the text contains a character in DISALLOWED_CHARACTER_RANGES. Stops at the first one.
 * @param {string} text Text to check
 * @returns {boolean}
 */
function hasDisallowedCharacter(text) {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (DISALLOWED_CHARACTER_RANGES.some(([low, high]) => code >= low && code <= high)) {
      return true;
    }
  }
  return false;
}

/**
 * True when a link or image URL uses an allowed scheme or is clearly relative.
 * The URL is checked as the lexer returns it. The lexer does not decode entities in URLs, and a browser
 * does, so anything that is not plainly an allowed scheme or a relative path is refused.
 * @param {string} href URL from a link, image or reference definition
 * @param {readonly string[]} allowedSchemes Lower-case schemes that are allowed
 * @returns {boolean}
 */
function isAllowedUrl(href, allowedSchemes) {
  const url = typeof href === "string" ? href : "";
  const schemeMatch = url.match(URL_SCHEME_PATTERN);
  if (schemeMatch) {
    return allowedSchemes.includes(schemeMatch[1].toLowerCase());
  }
  if (RELATIVE_URL_START_PATTERN.test(url)) {
    return true;
  }
  const leadingSegment = url.split(URL_LEADING_SEGMENT_END_PATTERN)[0];
  return !UNSAFE_LEADING_SEGMENT_PATTERN.test(leadingSegment);
}

/**
 * The validation error for a single token, ignoring its children.
 * @param {object} token Token from the marked lexer
 * @returns {string|null}
 */
function getTokenError(token) {
  switch (token.type) {
    case "html":
      return VALIDATION_ERROR.HTML_NOT_ALLOWED;
    case "link":
    case "def":
      return isAllowedUrl(token.href, MESSAGE_LINK_SCHEMES) ? null : VALIDATION_ERROR.UNSAFE_LINK;
    case "image":
      return isAllowedUrl(token.href, MESSAGE_IMAGE_SCHEMES) ? null : VALIDATION_ERROR.UNSAFE_LINK;
    default:
      return null;
  }
}

/**
 * Pushes a token's children onto the stack: inline tokens, list items and table cells.
 * @param {object} token Token from the marked lexer
 * @param {object[]} stack Tokens still to visit
 */
function pushChildren(token, stack) {
  if (Array.isArray(token.tokens)) {
    stack.push(...token.tokens);
  }
  if (Array.isArray(token.items)) {
    stack.push(...token.items);
  }
  if (Array.isArray(token.header)) {
    token.header.forEach((cell) => stack.push(...(cell.tokens || [])));
  }
  if (Array.isArray(token.rows)) {
    token.rows.forEach((row) => row.forEach((cell) => stack.push(...(cell.tokens || []))));
  }
}

/**
 * Visits every token and returns the first validation error. This walker stops at the first problem;
 * marked.walkTokens cannot stop early and is far slower on large inputs made of many tags.
 * @param {object[]} tokens Top-level tokens from the marked lexer
 * @returns {string|null}
 */
function findTokenError(tokens) {
  const stack = [...tokens];
  while (stack.length > 0) {
    const token = stack.pop();
    const error = getTokenError(token);
    if (error) {
      return error;
    }
    pushChildren(token, stack);
  }
  return null;
}

/**
 * Checks Markdown message text without changing it. Rejects control and text-direction characters,
 * raw HTML anywhere a Markdown renderer would see it, and link or image URLs whose scheme is not
 * allowed (including reference definitions, used or not). Tags inside code spans and code blocks,
 * autolinks, comparisons and entities are allowed. Length and emptiness are not checked here.
 * @param {string} text Markdown text
 * @returns {string|null} null when the text is valid, otherwise a VALIDATION_ERROR value
 */
function validateMarkdownContent(text) {
  if (hasDisallowedCharacter(text)) {
    return VALIDATION_ERROR.DISALLOWED_CHARACTERS;
  }
  const tokens = marked.lexer(text, { gfm: true });
  const tokenError = findTokenError(tokens);
  if (tokenError) {
    return tokenError;
  }
  const definitions = Object.values(tokens.links || {});
  const unsafeDefinition = definitions.some(
    (definition) => !isAllowedUrl(definition?.href, MESSAGE_LINK_SCHEMES)
  );
  return unsafeDefinition ? VALIDATION_ERROR.UNSAFE_LINK : null;
}

module.exports = { validateMarkdownContent, VALIDATION_ERROR };
