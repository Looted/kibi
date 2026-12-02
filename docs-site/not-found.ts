/**
 * Body of the 404 page. GitHub Pages serves 404.html at whatever address was
 * requested, so every link starts at the site root instead of being relative.
 */
export function notFoundContent(): string {
  const links = [
    ["/", "Home"],
    ["/guide/welcome.html", "What is Kibi?"],
    ["/guide/quick-start.html", "Quick start"],
    ["/reference/cli.html", "CLI reference"],
    ["/reference/mcp.html", "MCP tools"],
  ]
    .map(([href, label]) => `    <li><a href="${href}">${label}</a></li>`)
    .join("\n");
  return `<div class="page-head">
  <h1>Page not found</h1>
  <p class="page-desc">This address is not part of the Kibi documentation. It may have moved; search the docs with <kbd>/</kbd>, or start from one of these pages.</p>
</div>
<div class="prose">
  <ul>
${links}
  </ul>
</div>`;
}
