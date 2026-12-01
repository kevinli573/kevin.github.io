# Hi, I'm Kevin

Markdown files with `layout: post` support inline math such as `$h_t$`.
For a displayed equation, leave a blank line before and after the block.

```markdown
$$
\begin{aligned}
h_t &= A h_{t-1} + B x_t \\
y_t &= C h_t
\end{aligned}
$$
```

The local Jekyll build preserves TeX inside single-dollar delimiters. In
GitHub Pages branch builds, which skip custom plugins, use Kramdown’s native
inline form (for example, `$$S = \{x\}$$` inside a sentence) for formulas
containing Markdown-sensitive characters. Display blocks work in both builds.
