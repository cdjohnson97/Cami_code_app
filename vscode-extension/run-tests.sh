#!/usr/bin/env bash
# Lance les tests d'intégration dans une copie isolée de VS Code (profil et extensions à part).
set -e
cd "$(dirname "$0")"
node build.mjs --tests >/dev/null 2>&1
CODE="${VSCODE_EXE:-$LOCALAPPDATA/Programs/Microsoft VS Code/Code.exe}"
S="${TMPDIR:-/tmp}/kyacode-vscode-test"
rm -rf "$S"; mkdir -p "$S"
export KYACODE_TEST_OUT="$S/out.txt"
set +e
"$CODE" --user-data-dir "$S/user" --extensions-dir "$S/ext" --disable-extensions --skip-welcome \
  --disable-workspace-trust --extensionDevelopmentPath="$PWD" --extensionTestsPath="$PWD/dist-test/suite.js" > "$S/vscode.log" 2>&1
code=$?
cat "$S/out.txt" 2>/dev/null
exit $code
