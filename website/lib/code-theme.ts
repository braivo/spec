const color = (name: string) => `var(--color-${name})`;
const token = (scope: string, name: string) => ({ scope, settings: { foreground: color(name) } });

/**
 * A JSON highlighting theme in the site's color variables, which follow the
 * light or dark theme by themselves.
 */
export const codeTheme = {
  name: "braivo",
  colors: {
    "editor.background": color("fd-card"),
    "editor.foreground": color("fd-foreground"),
  },
  tokenColors: [
    token("punctuation", "bv-code-punctuation"),
    token("string", "fd-primary"),
    token("punctuation.definition.string", "fd-primary"),
    token("support.type.property-name", "fd-foreground"),
    token("punctuation.support.type.property-name", "fd-foreground"),
    token("constant", "bv-code-number"),
  ],
};
