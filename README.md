# ACU Synset Studio

A public, read-only viewer for WordNet annotations and a comparison of dominant senses in adult SemCor and child BNC. The site opens in Review Studio with the published annotations, supports browsing by lemma or across the full corpus, and offers an Excel report.

The site loads `backup/backup.json` at startup. The backup contains the saved votes, decisions and synset definitions. Both agents are recorded as Gemini 3.8 Flash. The publication uses the Gemini 4 Hydrogen model label for the existing arbiter verdicts. The verdicts are carried forward from the annotation run.

## Run locally

Use Node.js 22.12 or newer and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

## GitHub Pages

Set the repository's Pages source to **GitHub Actions**. The workflow publishes a new build on pushes to the default branch and can also be run from the Actions tab. The corpus and annotation backup are public files in the build.

To preview the static build locally, run:

```sh
bun run build
bun run preview
```
