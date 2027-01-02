export function renderTemplate(template, vars = {}) {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key] ?? "") : ""
  );
}

export function parseTemplateBundle(bundleHtml) {
  const map = {};
  const pattern = /<template\s+id="([^"]+)">\r?\n?([\s\S]*?)\r?\n?<\/template>/g;
  let match;
  while ((match = pattern.exec(bundleHtml)) !== null) {
    map[match[1]] = match[2];
  }
  return map;
}
