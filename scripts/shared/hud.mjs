export function hudColumn(html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return null;
  return root.querySelector('.col.left')
    ?? root.querySelector('[data-column="left"], .left')
    ?? root.querySelector('.col');
}
