const { MESSAGE_CONTENT_MAX_LENGTH } = require("../../constants/message-constants");
const {
  validateMarkdownContent,
  VALIDATION_ERROR,
} = require("../../utility/markdown-content-validator");

describe("markdown-content-validator", () => {
  beforeAll(() => {
    // Pure function with no setup; present to keep the house structure.
  });

  describe("validateMarkdownContent", () => {
    const BASE_CASE = {
      text: "**Hello** see [the docs](https://example.com/docs) and `<div>` in code",
    };

    const runCase = ({ input, expected }) => {
      // Act
      const result = validateMarkdownContent(input.text);
      // Assert
      expect(result).toBe(expected.result);
    };

    describe("golden path", () => {
      const goldenPathCases = [
        {
          name: "should return null when the text is ordinary Markdown with a safe link and a tag inside code",
          input: { text: BASE_CASE.text },
          expected: { result: null },
        },
      ];

      it.each(goldenPathCases)("$name", runCase);
    });

    describe("core", () => {
      const coreCases = [
        {
          name: "should return HTML_NOT_ALLOWED when the text contains an inline HTML tag",
          input: { text: "a <b>bold</b> c" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return UNSAFE_LINK when a link uses the javascript scheme",
          input: { text: "[a](javascript:alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an image uses mailto, which is allowed for links only",
          input: { text: "![i](mailto:x@y.z)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an unused reference definition has an unsafe URL",
          input: { text: "[r]: javascript:alert(1)\n\ntext" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text contains a NUL character",
          input: { text: "a\u0000b" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS before HTML_NOT_ALLOWED when the text has both",
          input: { text: "<b>x</b>\u0007" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
      ];

      it.each(coreCases)("$name", runCase);

      const coreCasesMarkdownAccepted = [
        {
          name: "should return null when the text has ATX headings",
          input: { text: "# H1\n## H2\n###### H6" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has setext headings",
          input: { text: "Title\n=====\nSub\n-----" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has emphasis and strikethrough",
          input: { text: "**bold** __bold__ *it* _it_ ***both*** ~~strike~~" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has bulleted, numbered and nested lists",
          input: { text: "- a\n* b\n+ c\n  - nested\n1. one\n2) two" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has task lists",
          input: { text: "- [ ] todo\n- [x] done" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has nested blockquotes",
          input: { text: "> quote\n>> nested\n> - list in quote" },
          expected: { result: null },
        },
        {
          name: "should return null when an inline link has an ampersand in the URL",
          input: { text: '[text](https://a.b/c?x=1&y=2 "title")' },
          expected: { result: null },
        },
        {
          name: "should return null when the text has reference links",
          input: { text: '[text][1]\n\n[1]: https://a.b "T"' },
          expected: { result: null },
        },
        {
          name: "should return null when the text has an image",
          input: { text: "![alt text](https://a.b/i.png)" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has an autolink",
          input: { text: "<https://example.com>" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has an email autolink",
          input: { text: "<user@example.com>" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a bare URL",
          input: { text: "https://example.com/a_b_c" },
          expected: { result: null },
        },
        {
          name: "should return null when a code span contains comparisons",
          input: { text: "use `a < b && c > d` here" },
          expected: { result: null },
        },
        {
          name: "should return null when a code span contains a tag",
          input: { text: "use `<div>` here" },
          expected: { result: null },
        },
        {
          name: "should return null when fenced code contains tags",
          input: { text: '```html\n<div class="x">hi</div>\n```' },
          expected: { result: null },
        },
        {
          name: "should return null when fenced code contains comparisons",
          input: { text: "```\nif (a<b && c>d) {}\n```" },
          expected: { result: null },
        },
        {
          name: "should return null when indented code contains tags",
          input: { text: "text\n\n    <div>code</div>\n    second" },
          expected: { result: null },
        },
        {
          name: "should return null when fenced code inside a blockquote contains a tag",
          input: { text: "> ```\n> <b>x</b>\n> ```" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a table",
          input: { text: "| a | b |\n|---|:-:|\n| 1 | 2 |" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has horizontal rules",
          input: { text: "---\n***\n___" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has backslash escapes",
          input: { text: "\\*not italic\\* \\_x\\_ \\# \\<b\\>" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has hard line breaks",
          input: { text: "line one  \nline two\\\nline three" },
          expected: { result: null },
        },
        {
          name: "should return null when comparisons appear outside code",
          input: { text: "x <3 y, 2 < 3, 5 > 4, a<b && c>d" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has ampersands and entities",
          input: { text: "R&D & Q&A &copy; &#169; &lt;b&gt;" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has quotes and apostrophes",
          input: { text: 'He said "hi" and it\'s fine' },
          expected: { result: null },
        },
        {
          name: "should return null when a tag is shown as code next to text",
          input: { text: "`<b>` and literal ok" },
          expected: { result: null },
        },
        {
          name: "should return null when a generic type is written in a code span",
          input: { text: "`List<String>`" },
          expected: { result: null },
        },
      ];

      it.each(coreCasesMarkdownAccepted)("$name", runCase);
    });

    describe("edge cases", () => {
      const edgeCasesHtmlRejected = [
        {
          name: "should return HTML_NOT_ALLOWED when the text has a script block",
          input: { text: "<script>alert(1)</script>\n\nhi" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when an image tag has an event handler",
          input: { text: "x <img src=x onerror=alert(1)> y" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when the text has an HTML comment",
          input: { text: "a <!-- c --> b" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when the text has a div block",
          input: { text: "<div>\nhi\n</div>" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when tags are nested",
          input: { text: "<<b>b>x" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a tag is inside a blockquote",
          input: { text: "> <b>x</b> y" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a tag is inside a list",
          input: { text: "- <i>x</i>\n- y" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a tag is inside a table cell",
          input: { text: "| a | b |\n|---|---|\n| <b>x</b> | 2 |" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a tag is inside link text",
          input: { text: "[<b>x</b>](https://a.b)" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a real tag follows a code span showing the same tag",
          input: { text: "`<b>` then <b>real</b>" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a generic type is written outside a code span",
          input: { text: "List<String>" },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
      ];

      it.each(edgeCasesHtmlRejected)("$name", runCase);

      const edgeCasesUnsafeUrls = [
        {
          name: "should return UNSAFE_LINK when the javascript scheme is mixed case",
          input: { text: "[a](JaVaScRiPt:alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a numeric entity replaces the colon",
          input: { text: "[a](javascript&#58;alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a named entity replaces the colon",
          input: { text: "[a](javascript&colon;alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when the scheme is percent-escaped",
          input: { text: "[a](java%73cript:alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a tab is inside the scheme",
          input: { text: "[a](<java\tscript:alert(1)>)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when the URL starts with a backslash",
          input: { text: "[a](\\javascript:alert(1))" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a link uses vbscript",
          input: { text: "[a](vbscript:x)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a link uses file",
          input: { text: "[a](file:///etc/passwd)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an image uses a data URL",
          input: { text: "![i](data:text/html;base64,AAA)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an autolink uses javascript",
          input: { text: "<javascript:alert(1)>" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when a used reference definition is unsafe",
          input: { text: "[a][r]\n\n[r]: javascript:alert(1)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an unsafe link is in a table cell",
          input: { text: "| a |\n|---|\n| [x](javascript:y) |" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
        {
          name: "should return UNSAFE_LINK when an unsafe link is in a list",
          input: { text: "- [x](javascript:y)" },
          expected: { result: VALIDATION_ERROR.UNSAFE_LINK },
        },
      ];

      it.each(edgeCasesUnsafeUrls)("$name", runCase);

      const edgeCasesAllowedUrls = [
        {
          name: "should return null when a link uses https",
          input: { text: "[a](https://example.com)" },
          expected: { result: null },
        },
        {
          name: "should return null when an image uses http",
          input: { text: "![i](http://example.com/i.png)" },
          expected: { result: null },
        },
        {
          name: "should return null when a link uses mailto",
          input: { text: "[a](mailto:x@y.z)" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a www link",
          input: { text: "www.example.com" },
          expected: { result: null },
        },
        {
          name: "should return null when a link is root-relative",
          input: { text: "[a](/rel)" },
          expected: { result: null },
        },
        {
          name: "should return null when a link is an anchor",
          input: { text: "[a](#anchor)" },
          expected: { result: null },
        },
        {
          name: "should return null when a link is scheme-relative",
          input: { text: "[a](//host/path)" },
          expected: { result: null },
        },
        {
          name: "should return null when links are dot, query or path relative",
          input: { text: "[a](./x) [b](../y) [c](?q=1) [d](docs/page)" },
          expected: { result: null },
        },
        {
          name: "should return null when an image is relative",
          input: { text: "![i](images/a.png)" },
          expected: { result: null },
        },
      ];

      it.each(edgeCasesAllowedUrls)("$name", runCase);

      const edgeCasesDisallowedCharacters = [
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a bell character",
          input: { text: "a\u0007b" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a vertical tab",
          input: { text: "a\u000Bb" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a form feed",
          input: { text: "a\u000Cb" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has an escape character",
          input: { text: "a\u001Bb" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has DEL",
          input: { text: "a\u007Fb" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a C1 control",
          input: { text: "a\u0085b" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a right-to-left override",
          input: { text: "abc\u202Efed" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has a left-to-right embedding",
          input: { text: "a\u202Ab" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
        {
          name: "should return DISALLOWED_CHARACTERS when the text has directional isolates",
          input: { text: "a\u2066b\u2069" },
          expected: { result: VALIDATION_ERROR.DISALLOWED_CHARACTERS },
        },
      ];

      it.each(edgeCasesDisallowedCharacters)("$name", runCase);

      const edgeCasesOrdinaryCharacters = [
        {
          name: "should return null when the text has tab, line feed and carriage return",
          input: { text: "tab\there\r\nok\n" },
          expected: { result: null },
        },
        {
          name: "should return null when right-to-left text has direction marks",
          input: {
            text: "\u05E9\u05DC\u05D5\u05DD \u05E2\u05D5\u05DC\u05DD \u200F mark \u200E",
          },
          expected: { result: null },
        },
        {
          name: "should return null when an emoji is joined with zero-width joiners",
          input: { text: "\u{1F468}\u200D\u{1F469}\u200D\u{1F467} family" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has an Arabic letter mark",
          input: { text: "\u0627\u061C123" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a zero-width space",
          input: { text: "long\u200Bword" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a zero-width non-joiner",
          input: { text: "\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645" },
          expected: { result: null },
        },
        {
          name: "should return null when the text has a word joiner",
          input: { text: "no\u2060break" },
          expected: { result: null },
        },
        {
          name: "should return null when the text starts with a byte order mark",
          input: { text: "\uFEFFhello" },
          expected: { result: null },
        },
        {
          name: "should return null when the text is empty, because emptiness is checked by the service",
          input: { text: "" },
          expected: { result: null },
        },
        {
          name: "should return null when the text is only whitespace, because emptiness is checked by the service",
          input: { text: "   \n\t" },
          expected: { result: null },
        },
      ];

      it.each(edgeCasesOrdinaryCharacters)("$name", runCase);
    });

    describe("comprehensive", () => {
      const comprehensiveCases = [
        {
          name: "should return null when plain text is at the maximum message length",
          input: { text: "a".repeat(MESSAGE_CONTENT_MAX_LENGTH) },
          expected: { result: null },
        },
        {
          name: "should return HTML_NOT_ALLOWED when a maximum-length text is made only of tags",
          input: { text: "<b>".repeat(Math.floor(MESSAGE_CONTENT_MAX_LENGTH / 3)) },
          expected: { result: VALIDATION_ERROR.HTML_NOT_ALLOWED },
        },
      ];

      it.each(comprehensiveCases)("$name", runCase);
    });
  });
});
