export type TemplateVars = Record<string, string | number | boolean | null | undefined>;

export function renderTemplate(template: string, vars: TemplateVars = {}): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key] ?? '') : '',
  );
}
