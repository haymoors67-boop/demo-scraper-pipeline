# Publish checklist — operator steps

This repo is **publish-ready but unpublished** (no git remote). It is portfolio
piece #1: a deterministic, offline-tested TypeScript scraping pipeline. The steps
below take it public. Everything is a one-time operator action — nothing here runs
automatically.

Target: a **public** GitHub repo that a reviewer can `git clone && npm install &&
npm test` with no extra setup and no CI service. The acceptance proof is the local
`npm test` (35 tests, green), so **no GitHub Actions / CI is required**.

---

## 0. Before you publish (2 minutes)

- [ ] **Fill the license holder.** Edit `LICENSE` — replace
      `<OPERATOR NAME — fill in before publishing>` with your name / business name.
- [ ] **Pick the public repo name.** Suggested: `demo-scraper-pipeline`.
- [ ] **Decide the identity** on the commit(s) is one you're happy to publish
      (`git log` — author/email). Rewrite with `git commit --amend --author=…` if not.

## 1. Verify locally — the pre-publish gate

Run from the repo root. All three must be clean before you push:

```bash
npm install         # deps resolve
npm run typecheck   # tsc --noEmit -> exit 0
npm test            # vitest -> 35 passed
```

- [ ] `npm test` shows **35 passed** and exits 0.
- [ ] `git status` is clean (the sample `data/` + `report/` outputs are committed on purpose).

## 2. Create the public GitHub repo

**Option A — GitHub CLI** (if `gh` is installed and authenticated):

```bash
gh repo create demo-scraper-pipeline --public --source . --remote origin --push
```

That single command creates the repo, wires `origin`, and pushes. If it succeeds,
**skip step 3** and go to step 4.

**Option B — web UI** (no `gh`; this is the current environment — `gh` is absent):

1. Go to <https://github.com/new>.
2. Repository name: `demo-scraper-pipeline`; visibility: **Public**.
3. **Do not** initialise with a README, .gitignore, or license (this repo already has them).
4. Create the repository and copy the `git@github.com:…` (SSH) or `https://…` URL.

## 3. Add the remote and push (Option B only)

```bash
cd path/to/demo-scraper-pipeline
git remote add origin <YOUR_REPO_URL>      # e.g. git@github.com:you/demo-scraper-pipeline.git
git push -u origin HEAD
```

- [ ] `git remote -v` shows `origin`.
- [ ] The push succeeds and the branch appears on GitHub.

## 4. Verify the clone-and-test path (from scratch)

Prove a reviewer's experience in a clean directory — this is the real acceptance:

```bash
cd $(mktemp -d)
git clone <YOUR_REPO_URL> demo-check
cd demo-check
npm install
npm test        # expect: 35 passed
```

- [ ] Fresh clone installs and `npm test` is green with **no extra setup**.
- [ ] The repo's GitHub page renders the README, the report screenshot, and the LICENSE badge.

## 5. Optional polish

- [ ] Add repo topics: `typescript`, `web-scraping`, `playwright`, `cheerio`, `cli`.
- [ ] Set the repo description to the `package.json` `description` line.
- [ ] Link the published repo from the portfolio index once live.

---

**Done when:** the public URL is live and a from-scratch `git clone && npm install
&& npm test` passes for anyone. Record the URL in the portfolio index / hunt board.
