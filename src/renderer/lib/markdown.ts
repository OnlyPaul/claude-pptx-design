import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({
  // SECURITY: keep html:false. See 04-RESEARCH.md Pitfall 5.
  html: false,
  linkify: true,
  breaks: false,
  typographer: false,
});

const defaultFence =
  md.renderer.rules.fence ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (!token) return '';
  const copyText = token.content.replace(/"/g, '&quot;');
  return `<div class="md-fence" data-copy-text="${copyText}">${defaultFence(
    tokens,
    idx,
    options,
    env,
    self,
  )}</div>`;
};

export function renderMarkdown(src: string): string {
  return md.render(src);
}
