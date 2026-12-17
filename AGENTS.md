# ACU Synset Studio

- The public website is a read-only view of `backup/backup.json` and `public/data/concordance.json`. Vite emits the backup as a public asset. Keep credentials and private data out of the published files and repository.
- GitHub Actions builds the static site into `dist` and deploys it to GitHub Pages. Use the Pages base path for all local assets so the site also works below the repository path.
- The viewer opens in Review Studio with All labeled selected and the scope set to Lemma-by-lemma. The review applies filters before splitting results into 200-row pages.
- The site exposes review, sense counts and Excel download. Keep annotation, model calls, storage writes and data uploads out of the website.
- The annotation libraries retain their existing Gemini and browser-storage behavior for offline use and tests. Keep agent model metadata distinct from arbiter metadata. Changing a model name on a published annotation does not rerun it.
- Corpus rows have stable numeric IDs. Synset priority comes from column A fill color (`FFFF00` = 1, `FEFFBB` = 2, no fill = 3). The published backup includes custom definitions and overrides the bundled defaults.
- The Excel export builds the `overview`, `synsets`, `comparison` and `annotations` sheets from the published data. Keep the comparison to lemma, dominant sense per corpus, result and significance. Statistics live in `stats.ts`. The two overview charts are browser canvas PNGs.
- Let TanStack Router regenerate `src/routeTree.gen.ts`. Avoid rewriting published Git history.
