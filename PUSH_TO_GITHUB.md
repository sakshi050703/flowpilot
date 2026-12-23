# Getting this onto GitHub

The app is deployed and working. The repo is a local git repository with the commits in order, but
it is not on GitHub yet because I do not have access to your GitHub account.

Pick one of these.

## Option A, you push it (about two minutes)

1. On github.com, create an empty repository called `flowpilot`. Do not add a README, a licence or
   a gitignore, the repo already has them.
2. In the folder with this code:

```bash
git remote add origin https://github.com/sakshi050703/flowpilot.git
git branch -M main
git push -u origin main
```

If git asks for a password, use a personal access token with `repo` scope instead of your account
password.

3. Make sure the repository is public. The assignment asks for a public repo.

## Option B, give me access and I push it

Add your GitHub login to the vault (or sign in to GitHub in the browser I use), then tell me and I
will create the repository, push these commits and check the Actions run is green.

## After it is public

Add the repo link to the README and to the submission email. The CI workflow is already in
`.github/workflows/ci.yml` and runs lint and tests on every push.
